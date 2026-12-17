import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { createHash } from "node:crypto";
import { activeActor, actorBindings, type Principal } from "./authorization";
import { ApiError, readBytes } from "./http";
import { acceptsFile, allowedFile, clock, readSubmissionPolicy, windowOpen } from "./submission-policy";
import { checkZipDirectory, checkZipHeader, localHeaderBytes } from "./submission-zip";
import { batchFiles, editDraft, teamBytes, type BatchRow, type FileRow } from "./submissions";

const syntaxCheckBytes = 256 * 1024;
const transferTimeoutMs = 60_000;

export async function cleanSubmissionObjects(db: D1Database, bucket: R2Bucket, teamId: string) {
  // Leases time out after a crash. Delay cleanup of uncertain writes so the original PUT can settle.
  await db.prepare(`UPDATE submission_attempt SET status = 'retired'
    WHERE status = 'writing' AND lease_until <= ${clock} AND file_id IN (
      SELECT f.id FROM submission_file f JOIN submission_batch b ON b.id = f.batch_id WHERE b.team_id = ?
    )`).bind(teamId).run();
  const { results } = await db.prepare(`SELECT a.id, a.object_key FROM submission_attempt a
    JOIN submission_file f ON f.id = a.file_id JOIN submission_batch b ON b.id = f.batch_id
    WHERE b.team_id = ? AND a.status = 'retired' AND a.delete_after <= ${clock}
      AND NOT EXISTS (SELECT 1 FROM submission_file WHERE attempt_id = a.id)
    ORDER BY a.delete_after LIMIT 20`).bind(teamId).all<{ id: string; object_key: string }>();
  for (const attempt of results) {
    try {
      await bucket.delete(attempt.object_key);
      await db.prepare("DELETE FROM submission_attempt WHERE id = ? AND status = 'retired'").bind(attempt.id).run();
    } catch {
      // The private key remains queued for another cleanup pass.
    }
  }
}

function jsonStarted(bytes: Uint8Array) {
  const first = bytes.find((byte) => byte !== 32 && byte !== 10 && byte !== 13 && byte !== 9);
  if (first === undefined) return false;
  if (!'{"[-0123456789tfn'.includes(String.fromCharCode(first))) throw new ApiError("INVALID_SUBMISSION_JSON");
  return true;
}

// Check the stored prefix before attaching the object. Leading JSON whitespace may span chunks.
async function checkPrefix(bucket: R2Bucket, key: string, etag: string, zip: boolean) {
  const result = await bucket.get(key, { onlyIf: { etagMatches: etag },
    ...(zip ? { range: { offset: 0, length: localHeaderBytes } } : {}) });
  if (!result || !("body" in result)) throw new ApiError("SUBMISSION_UNAVAILABLE");
  if (zip) return checkZipHeader(Buffer.from(await result.arrayBuffer()));
  const reader = result.body.getReader();
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) throw new ApiError("INVALID_SUBMISSION_JSON");
      if (jsonStarted(chunk.value)) return;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

async function transfer(request: Request, file: FileRow, bucket: R2Bucket, key: string) {
  const mediaType = request.headers.get("content-type")?.toLowerCase().trim();
  const contentLength = request.headers.get("content-length");
  if (!request.body || request.headers.has("content-encoding")) throw new ApiError("INVALID_INPUT");
  if (mediaType !== file.media_type) throw new ApiError("UNSUPPORTED_SUBMISSION_FILE");
  if (contentLength !== null && Number(contentLength) !== file.byte_length) {
    throw new ApiError(Number(contentLength) > file.byte_length ? "SUBMISSION_TOO_LARGE" : "INVALID_INPUT");
  }
  const options = {
    onlyIf: { etagDoesNotMatch: "*" },
    httpMetadata: { contentType: file.media_type },
    customMetadata: { filename: encodeURIComponent(file.filename) },
  };
  const timeout = AbortSignal.timeout(transferTimeoutMs);
  // The HTTP length must match the already bounded draft. R2 verifies the browser digest.
  if (file.byte_length > 8 * 1024 * 1024) throw new ApiError("SUBMISSION_TOO_LARGE");
  const expected = request.headers.get("X-Content-SHA256");
  if (expected && contentLength && file.byte_length > syntaxCheckBytes) {
    if (!/^[a-f0-9]{64}$/.test(expected)) throw new ApiError("INVALID_INPUT");
    const object = await Promise.race([
      bucket.put(key, request.body as Parameters<R2Bucket["put"]>[1], { ...options, sha256: expected }),
      new Promise<never>((_, reject) => timeout.addEventListener("abort", () => reject(new ApiError("SUBMISSION_UNAVAILABLE")), { once: true })),
    ]).catch(() => { throw new ApiError("SUBMISSION_UNAVAILABLE"); });
    if (!object || object.size !== file.byte_length || object.checksums.toJSON().sha256 !== expected) {
      throw new ApiError("SUBMISSION_UNAVAILABLE");
    }
    await checkPrefix(bucket, key, object.etag, file.media_type === "application/zip");
    return { object, checksum: expected, transportStatus: "syntax_pending" as const };
  }
  // Older clients and unknown-length streams use one bounded buffer per transfer.
  const bytes = await readBytes(request, file.byte_length, "SUBMISSION_TOO_LARGE", timeout, true);
  let transportStatus: NonNullable<FileRow["transport_status"]> = "syntax_pending";
  if (file.media_type === "application/zip") {
    checkZipHeader(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  } else if (file.byte_length <= syntaxCheckBytes) {
    try {
      JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    } catch {
      throw new ApiError("INVALID_SUBMISSION_JSON");
    }
    transportStatus = "json_syntax_checked";
  } else {
    if (!jsonStarted(bytes)) throw new ApiError("INVALID_SUBMISSION_JSON");
  }
  const checksum = createHash("sha256").update(bytes).digest("hex");
  const object = await bucket.put(key, bytes, { ...options, sha256: checksum });
  if (!object || object.size !== file.byte_length) throw new ApiError("SUBMISSION_UNAVAILABLE");
  return { object, checksum, transportStatus };
}

export async function uploadFile(
  request: Request, db: D1Database, bucket: R2Bucket, actor: Principal, batch: BatchRow, fileId: string,
) {
  const file = (await batchFiles(db, batch.id)).find((entry) => entry.id === fileId);
  if (!file) throw new ApiError("NOT_FOUND");
  // A retry after a lost response returns the existing transfer, including after finalization.
  if (file.object_key) return;
  const policy = await readSubmissionPolicy(db);
  if (!policy.tasks[batch.task].available) throw new ApiError("SUBMISSIONS_CLOSED");
  if (batch.status !== "draft" || batch.expires_at <= new Date().toISOString()) throw new ApiError("SUBMISSION_CONFLICT");
  if (!acceptsFile(policy.tasks[batch.task].formats, file.filename, file.media_type)) {
    throw new ApiError("UNSUPPORTED_SUBMISSION_FILE");
  }
  if (file.byte_length > policy.maxFileBytes) throw new ApiError("SUBMISSION_TOO_LARGE");

  const attempt = crypto.randomUUID();
  const key = `submissions/${batch.team_id}/${batch.task}/${batch.id}/${file.id}/${attempt}`;
  const started = await db.prepare(`INSERT INTO submission_attempt (id, file_id, object_key, status, lease_until, delete_after)
    SELECT ?, f.id, ?, 'writing', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+120 seconds'),
      strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+720 seconds')
    FROM submission_file f JOIN submission_batch b ON b.id = f.batch_id
    JOIN submission_task_policy p ON p.task = b.task CROSS JOIN submission_settings s
    WHERE f.id = ? AND b.id = ? AND b.team_id = ? AND ${activeActor} AND ${editDraft} AND ${windowOpen}
      AND ${allowedFile} AND f.removed_at IS NULL AND f.attempt_id IS NULL AND f.byte_length <= s.max_file_bytes
      AND ${teamBytes} <= s.max_team_bytes
      AND NOT EXISTS (
        SELECT 1 FROM submission_attempt a WHERE a.file_id = f.id AND a.status <> 'stored' AND a.lease_until > ${clock}
      )
      AND (SELECT COUNT(*) FROM submission_attempt a WHERE a.status <> 'stored' AND a.lease_until > ${clock}) < 4
      AND (SELECT COUNT(*) FROM submission_attempt a JOIN submission_file af ON af.id = a.file_id
        JOIN submission_batch ab ON ab.id = af.batch_id
        WHERE ab.team_id = b.team_id AND a.status <> 'stored' AND a.lease_until > ${clock}) < s.parallel_uploads
    RETURNING id`).bind(attempt, key, file.id, batch.id, batch.team_id, ...actorBindings(actor), batch.team_id, batch.team_id).first();
  if (!started) {
    if (!(await readSubmissionPolicy(db)).tasks[batch.task].available) throw new ApiError("SUBMISSIONS_CLOSED");
    if (!(await db.prepare(`SELECT 1 WHERE ${activeActor}`).bind(...actorBindings(actor)).first())) throw new ApiError("SESSION_EXPIRED");
    if ((await batchFiles(db, batch.id)).find((item) => item.id === fileId)?.object_key) return;
    throw new ApiError("UPLOAD_BUSY");
  }

  let putConfirmed = false;
  try {
    const { object, checksum, transportStatus } = await transfer(request, file, bucket, key);
    putConfirmed = true;
    if (file.media_type === "application/zip") await checkZipDirectory(bucket, object);
    // A transfer that began in-window may settle after closing. Finalization has a separate window check.
    const [written] = await db.batch([
      db.prepare(`UPDATE submission_file SET attempt_id = ?
        WHERE id = ? AND removed_at IS NULL AND attempt_id IS NULL AND ${activeActor}
          AND EXISTS (SELECT 1 FROM submission_attempt a WHERE a.id = ? AND a.status = 'writing' AND a.lease_until > ${clock})
          AND EXISTS (SELECT 1 FROM submission_batch b WHERE b.id = ? AND b.team_id = ? AND ${editDraft})
        RETURNING id`).bind(attempt, file.id, ...actorBindings(actor), attempt, batch.id, batch.team_id),
      db.prepare(`UPDATE submission_attempt SET status = 'stored', uploaded_at = ${clock}, sha256 = ?, etag = ?, transport_status = ?
        WHERE id = ? AND changes() = 1`).bind(checksum, object.etag, transportStatus, attempt),
      db.prepare("UPDATE submission_batch SET revision = revision + 1 WHERE id = ? AND changes() = 1").bind(batch.id),
    ]);
    if (written.results.length === 1) return;
    if (!(await db.prepare(`SELECT 1 WHERE ${activeActor}`).bind(...actorBindings(actor)).first())) {
      throw new ApiError("SESSION_EXPIRED");
    }
    throw new ApiError("SUBMISSION_CONFLICT");
  } catch (error) {
    // The D1 write may have succeeded even if its response was lost. Only retire an unreferenced key.
    const safeToDeleteNow = putConfirmed || (error instanceof ApiError
      && ["INVALID_INPUT", "INVALID_SUBMISSION_JSON", "UNSUPPORTED_SUBMISSION_FILE"].includes(error.code)
      && file.byte_length <= syntaxCheckBytes);
    await db.prepare(`UPDATE submission_attempt SET status = 'retired', lease_until = ${clock},
        delete_after = CASE WHEN ? THEN ${clock} ELSE delete_after END
      WHERE id = ? AND status IN ('writing', 'retired')
        AND NOT EXISTS (SELECT 1 FROM submission_file WHERE attempt_id = ?)`)
      .bind(Number(safeToDeleteNow), attempt, attempt).run().catch(() => {});
    await cleanSubmissionObjects(db, bucket, batch.team_id).catch(() => {});
    const current = await batchFiles(db, batch.id).catch(() => []);
    if (current.find((item) => item.id === fileId)?.object_key === key) return;
    throw error;
  }
}
