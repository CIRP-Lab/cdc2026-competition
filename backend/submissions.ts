import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import type { TeamEligibility } from "../src/services/auth/contracts";
import type {
  ReceivedSubmission, SubmissionBatch, SubmissionFile, SubmissionFileInput, SubmissionHistory,
} from "../src/services/submissions/contracts";
import type { CompetitionTask } from "../src/types/portal";
import { activeActor, actorBindings, type Principal } from "./authorization";
import { ApiError } from "./http";
import { acceptsFile, checkedManifest, clock, compatibleDraft, readSubmissionPolicy, windowOpen } from "./submission-policy";

export interface BatchRow {
  id: string;
  team_id: string;
  task: CompetitionTask;
  status: "draft" | "received" | "abandoned" | "purged";
  eligibility: TeamEligibility;
  created_at: string;
  expires_at: string;
  revision: number;
  receipt_id: string;
  receipt_team_name: string;
  finalized_at: string;
  file_count: number;
  total_bytes: number;
  validation_status: ReceivedSubmission["validationStatus"];
  evaluation_status: ReceivedSubmission["evaluationStatus"];
}

export interface FileRow {
  batch_id: string;
  id: string;
  filename: string;
  byte_length: number;
  media_type: string;
  object_key: string | null;
  etag: string | null;
  uploaded_at: string | null;
  sha256: string | null;
  transport_status: SubmissionFile["transportStatus"];
  uploading: number;
}

export const editDraft = `b.status = 'draft' AND b.expires_at > ${clock}`;
export const validWindow = `EXISTS (
  SELECT 1 FROM submission_settings s JOIN submission_task_policy p ON p.task = b.task WHERE ${windowOpen}
)`;

export async function readBatch(db: D1Database, id: string, teamId: string | null) {
  const row = await db.prepare(`SELECT * FROM submission_batch
    WHERE id = ? AND (? IS NULL OR team_id = ?) AND status <> 'purged'`)
    .bind(id, teamId, teamId).first<BatchRow>();
  if (!row || (!teamId && row.status !== "received")) throw new ApiError("NOT_FOUND");
  return row;
}

export const fileSelection = `SELECT f.batch_id, f.id, f.filename, f.byte_length, f.media_type,
      a.object_key, a.etag, a.uploaded_at, a.sha256,
      CASE WHEN f.media_type = 'application/zip' AND a.status = 'stored' THEN 'zip_signature_checked'
        ELSE a.transport_status END AS transport_status,
      EXISTS (SELECT 1 FROM submission_attempt w
        WHERE w.file_id = f.id AND w.status = 'writing' AND w.lease_until > ${clock}) AS uploading
    FROM submission_file f LEFT JOIN submission_attempt a ON a.id = f.attempt_id`;

export async function batchFiles(db: D1Database, id: string) {
  const { results } = await db.prepare(`${fileSelection}
    WHERE f.batch_id = ? AND f.removed_at IS NULL ORDER BY f.rowid`).bind(id).all<FileRow>();
  return results;
}

function received(row: BatchRow): ReceivedSubmission {
  return {
    id: row.id,
    validationStatus: row.validation_status,
    evaluationStatus: row.evaluation_status,
    receipt: {
      id: row.receipt_id, teamName: row.receipt_team_name, task: row.task, eligibility: row.eligibility,
      finalizedAt: row.finalized_at, fileCount: row.file_count, totalBytes: row.total_bytes, status: "received",
    },
  };
}

export async function batchView(db: D1Database, row: BatchRow): Promise<SubmissionBatch> {
  const files = (await batchFiles(db, row.id)).map((file): SubmissionFile => ({
    id: file.id, filename: file.filename, byteLength: file.byte_length, mediaType: file.media_type,
    uploadedAt: file.uploaded_at, sha256: file.sha256, transportStatus: file.transport_status,
    status: file.object_key ? "uploaded" : file.uploading ? "uploading" : "pending",
  }));
  let status: SubmissionBatch["status"] = "abandoned";
  if (row.status === "received") status = "received";
  else if (row.status === "draft" && row.expires_at > new Date().toISOString()) {
    status = "draft";
    if (files.some((file) => file.status === "uploading")) status = "uploading";
    else if (files.length && files.every((file) => file.status === "uploaded")) {
      const limits = await db.prepare(`SELECT p.min_files, p.max_files FROM submission_task_policy p
        JOIN submission_batch b ON p.task = b.task WHERE b.id = ? AND ${compatibleDraft}`)
        .bind(row.id).first<{ min_files: number; max_files: number }>();
      if (limits && files.length >= limits.min_files && files.length <= limits.max_files) status = "ready";
    }
  }
  return {
    id: row.id, task: row.task, createdAt: row.created_at, expiresAt: row.expires_at, status, files,
    received: row.status === "received" ? received(row) : null,
  };
}

export async function teamDrafts(db: D1Database, teamId: string) {
  const { results } = await db.prepare(`SELECT b.* FROM submission_batch b WHERE team_id = ? AND ${editDraft}`)
    .bind(teamId).all<BatchRow>();
  return Promise.all(results.map((batch) => batchView(db, batch)));
}

export async function submissionHistory(
  db: D1Database, teamId: string | null, eligibility: TeamEligibility | null, before: string | null,
): Promise<SubmissionHistory> {
  const pageSize = 25;
  const { results } = await db.prepare(`SELECT * FROM submission_batch
    WHERE status = 'received' AND (? IS NULL OR team_id = ?) AND (? IS NULL OR eligibility = ?)
      AND (? IS NULL OR (finalized_at, id) <
        (SELECT finalized_at, id FROM submission_batch WHERE id = ? AND status = 'received'
          AND (? IS NULL OR team_id = ?) AND (? IS NULL OR eligibility = ?)))
    ORDER BY finalized_at DESC, id DESC LIMIT ?`)
    .bind(teamId, teamId, eligibility, eligibility, before, before, teamId, teamId, eligibility, eligibility, pageSize + 1)
    .all<BatchRow>();
  return { submissions: results.slice(0, pageSize).map(received), next: results.length > pageSize ? results[pageSize - 1].id : null };
}

// File metadata covers active reservations and received data. Retired attempts can still occupy R2.
export const teamBytes = `(SELECT COALESCE(SUM(f.byte_length), 0) FROM submission_file f
  JOIN submission_batch owner ON owner.id = f.batch_id
  WHERE owner.team_id = ? AND f.removed_at IS NULL)
  + (SELECT COALESCE(SUM(f.byte_length), 0) FROM submission_attempt a
    JOIN submission_file f ON f.id = a.file_id JOIN submission_batch owner ON owner.id = f.batch_id
    WHERE owner.team_id = ? AND a.status = 'retired')`;

const insertManifest = `INSERT INTO submission_file (id, batch_id, filename, filename_key, byte_length, media_type)
  SELECT value ->> '$.id', ?, value ->> '$.filename', value ->> '$.filenameKey',
    value ->> '$.byteLength', value ->> '$.mediaType'
  FROM json_each(?) WHERE changes() = 1`;

export async function saveManifest(
  db: D1Database, actor: Principal, teamId: string, task: CompetitionTask, files: SubmissionFileInput[], existing?: string,
) {
  const policy = await readSubmissionPolicy(db);
  if (!policy.tasks[task].available) throw new ApiError("SUBMISSIONS_CLOSED");
  const manifest = checkedManifest(files, policy, task);
  const total = manifest.reduce((sum, file) => sum + file.byteLength, 0);
  const id = existing ?? crypto.randomUUID();
  const payload = JSON.stringify(manifest);
  const allowedManifest = `NOT EXISTS (
    SELECT 1 FROM json_each(?) item WHERE NOT EXISTS (
      SELECT 1 FROM submission_allowed_format fmt
      WHERE fmt.task = p.task AND fmt.media_type = item.value ->> '$.mediaType'
        AND substr(item.value ->> '$.filenameKey', -length(fmt.extension)) = fmt.extension
        AND (item.value ->> '$.byteLength') <= s.max_file_bytes
    )
  )`;
  const change = existing
    ? db.prepare(`UPDATE submission_batch AS b SET revision = revision + 1
        WHERE b.id = ? AND b.team_id = ? AND ${editDraft} AND ${validWindow} AND ${activeActor}
          AND NOT EXISTS (SELECT 1 FROM submission_file f JOIN json_each(?) m ON f.filename_key = m.value ->> '$.filenameKey'
            WHERE f.batch_id = b.id AND f.removed_at IS NULL)
          AND EXISTS (
            SELECT 1 FROM submission_settings s JOIN submission_task_policy p ON p.task = b.task
            WHERE ${allowedManifest} AND ? + (SELECT COUNT(*) FROM submission_file WHERE batch_id = b.id AND removed_at IS NULL) <= p.max_files
              AND ? + (SELECT COALESCE(SUM(byte_length), 0) FROM submission_file WHERE batch_id = b.id AND removed_at IS NULL) <= s.max_batch_bytes
              AND ? + ${teamBytes} <= s.max_team_bytes
          ) RETURNING id`)
        .bind(id, teamId, ...actorBindings(actor), payload, payload, manifest.length, total, total, teamId, teamId)
    : db.prepare(`INSERT INTO submission_batch (id, team_id, task, eligibility, created_at, expires_at)
        SELECT ?, t.id, p.task, t.eligibility, ${clock}, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+' || s.draft_ttl_seconds || ' seconds')
        FROM team t JOIN submission_task_policy p ON p.task = ? CROSS JOIN submission_settings s
        WHERE t.id = ? AND ${windowOpen} AND ${activeActor} AND ${allowedManifest} AND ? <= p.max_files
          AND ? <= s.max_batch_bytes AND ? + ${teamBytes} <= s.max_team_bytes
          AND (s.allow_resubmissions = 1 OR NOT EXISTS (
            SELECT 1 FROM submission_batch WHERE team_id = t.id AND task = p.task AND status = 'received'
          ))
        ON CONFLICT DO NOTHING RETURNING id`)
        .bind(id, task, teamId, ...actorBindings(actor), payload, manifest.length, total, total, teamId, teamId);

  const [result] = await db.batch([change, db.prepare(insertManifest).bind(id, payload)]);
  if (result.results.length !== 1) {
    if (!(await readSubmissionPolicy(db)).tasks[task].available) throw new ApiError("SUBMISSIONS_CLOSED");
    if (existing) {
      const batch = await readBatch(db, id, teamId);
      const stored = await batchFiles(db, id);
      if (batch.status !== "draft" || batch.expires_at <= new Date().toISOString()
        || stored.some(({ filename }) => manifest.some(({ filenameKey }) => filename.normalize("NFC").toLowerCase() === filenameKey))) {
        throw new ApiError("SUBMISSION_CONFLICT");
      }
    } else if (await db.prepare(`SELECT 1 FROM submission_batch
      WHERE team_id = ? AND task = ? AND (status = 'draft' OR (status = 'received' AND ? = 0))`)
      .bind(teamId, task, Number(policy.allowResubmissions)).first()) {
      throw new ApiError("SUBMISSION_CONFLICT");
    }
    throw new ApiError("SUBMISSION_LIMIT");
  }
  return batchView(db, await readBatch(db, id, teamId));
}

export async function removeDraftFile(db: D1Database, actor: Principal, teamId: string, id: string, fileId: string) {
  const [removed] = await db.batch([
    db.prepare(`UPDATE submission_file SET removed_at = ${clock}, attempt_id = NULL
      WHERE id = ? AND batch_id = ? AND removed_at IS NULL AND ${activeActor}
        AND EXISTS (SELECT 1 FROM submission_batch b WHERE b.id = ? AND b.team_id = ? AND ${editDraft})
      RETURNING id`).bind(fileId, id, ...actorBindings(actor), id, teamId),
    db.prepare("UPDATE submission_batch SET revision = revision + 1 WHERE id = ? AND changes() = 1").bind(id),
  ]);
  if (!removed.results.length) throw new ApiError("SUBMISSION_CONFLICT");
}

export async function abandonDraft(db: D1Database, actor: Principal, teamId: string, id: string) {
  const changed = await db.prepare(`UPDATE submission_batch AS b SET status = 'abandoned'
    WHERE id = ? AND team_id = ? AND status = 'draft' AND ${activeActor} RETURNING id`)
    .bind(id, teamId, ...actorBindings(actor)).first();
  if (!changed && (await readBatch(db, id, teamId)).status !== "abandoned") throw new ApiError("SUBMISSION_CONFLICT");
}

export async function closeExpiredDrafts(db: D1Database, actor: Principal, teamId: string) {
  await db.prepare(`UPDATE submission_batch SET status = 'abandoned'
    WHERE team_id = ? AND status = 'draft' AND expires_at <= ${clock} AND ${activeActor}`)
    .bind(teamId, ...actorBindings(actor)).run();
}

export async function finalizeBatch(db: D1Database, bucket: R2Bucket, actor: Principal, batch: BatchRow) {
  if (batch.status === "received") return received(batch);
  const policy = await readSubmissionPolicy(db);
  if (!policy.tasks[batch.task].available) throw new ApiError("SUBMISSIONS_CLOSED");
  if (batch.status !== "draft" || batch.expires_at <= new Date().toISOString()) throw new ApiError("SUBMISSION_CONFLICT");

  const files = await batchFiles(db, batch.id);
  if (files.length < policy.tasks[batch.task].minFiles || files.some((file) => !file.object_key)) {
    throw new ApiError("SUBMISSION_INCOMPLETE");
  }
  if (files.some((file) => !acceptsFile(policy.tasks[batch.task].formats, file.filename, file.media_type))) {
    throw new ApiError("UNSUPPORTED_SUBMISSION_FILE");
  }
  const total = files.reduce((sum, file) => sum + file.byte_length, 0);
  if (files.length > policy.tasks[batch.task].maxFiles || total > policy.maxBatchBytes
    || files.some((file) => file.byte_length > policy.maxFileBytes)) throw new ApiError("SUBMISSION_LIMIT");

  for (const file of files) {
    if (!file.object_key) throw new ApiError("SUBMISSION_INCOMPLETE");
    const object = await bucket.head(file.object_key);
    if (object?.etag !== file.etag || object?.size !== file.byte_length) throw new ApiError("SUBMISSION_INCOMPLETE");
  }

  const largest = Math.max(...files.map((file) => file.byte_length));
  const updated = await db.prepare(`UPDATE submission_batch AS b SET status = 'received',
      finalized_at = ${clock}, receipt_id = ?, receipt_team_name = (SELECT display_name FROM team WHERE id = b.team_id),
      file_count = ?, total_bytes = ?, validation_status = 'pending'
    WHERE b.id = ? AND b.team_id = ? AND b.revision = ? AND ${compatibleDraft} AND ${editDraft} AND ${validWindow} AND ${activeActor}
      AND EXISTS (SELECT 1 FROM submission_settings s JOIN submission_task_policy p ON p.task = b.task
        WHERE ? BETWEEN p.min_files AND p.max_files AND ? <= s.max_batch_bytes AND ? <= s.max_file_bytes
          AND (s.allow_resubmissions = 1 OR NOT EXISTS (
            SELECT 1 FROM submission_batch prior WHERE prior.team_id = b.team_id AND prior.task = b.task AND prior.status = 'received')))
    RETURNING *`)
    .bind(crypto.randomUUID(), files.length, total, batch.id, batch.team_id, batch.revision,
      ...actorBindings(actor), files.length, total, largest).first<BatchRow>();
  if (updated) return received(updated);
  const current = await readBatch(db, batch.id, batch.team_id);
  if (current.status === "received") return received(current);
  if (!(await readSubmissionPolicy(db)).tasks[batch.task].available) throw new ApiError("SUBMISSIONS_CLOSED");
  if (!(await db.prepare(`SELECT 1 WHERE ${activeActor}`).bind(...actorBindings(actor)).first())) throw new ApiError("SESSION_EXPIRED");
  throw new ApiError("SUBMISSION_CONFLICT");
}
