import type { R2Bucket } from "@cloudflare/workers-types";
import { createHash } from "node:crypto";
import { organizerPreviewMaxBytes } from "../src/services/submissions/organizer-contracts";
import { ApiError, privateFile } from "./http";
import type { FileRow } from "./submissions";

export async function submissionBytes(bucket: R2Bucket, file: FileRow) {
  if (!file.object_key || !file.etag || !file.sha256) throw new ApiError("SUBMISSION_OBJECT_INVALID");
  const object = await bucket.get(file.object_key, { onlyIf: { etagMatches: file.etag } });
  if (!object) throw new ApiError("SUBMISSION_OBJECT_MISSING");
  if (!("body" in object) || object.size !== file.byte_length) {
    if ("body" in object) await object.body.cancel().catch(() => {});
    throw new ApiError("SUBMISSION_OBJECT_INVALID");
  }
  return object;
}

export async function downloadSubmission(bucket: R2Bucket, file: FileRow, headers: Headers) {
  const object = await submissionBytes(bucket, file);
  // R2 validates SHA-256 on PUT. Older streamed objects need a local digest.
  const stored = object.checksums.toJSON().sha256;
  let verified = object.body as ReadableStream;
  if (stored) {
    if (stored !== file.sha256) {
      await object.body.cancel();
      throw new ApiError("SUBMISSION_OBJECT_INVALID");
    }
  } else {
    if (object.size > 8 * 1024 * 1024) {
      await object.body.cancel();
      throw new ApiError("SUBMISSION_OBJECT_INVALID");
    }
    const bytes = await object.arrayBuffer();
    if (bytes.byteLength !== file.byte_length || createHash("sha256").update(new Uint8Array(bytes)).digest("hex") !== file.sha256) {
      throw new ApiError("SUBMISSION_OBJECT_INVALID");
    }
    verified = new Response(bytes).body!;
  }
  return privateFile(verified, "application/octet-stream", headers, file.filename, file.sha256 ?? undefined);
}

export async function previewSubmission(bucket: R2Bucket, file: FileRow) {
  if (file.byte_length > organizerPreviewMaxBytes || file.media_type !== "application/json") throw new ApiError("PREVIEW_UNAVAILABLE");
  const object = await submissionBytes(bucket, file);
  const bytes = new Uint8Array(await object.arrayBuffer());
  if (bytes.byteLength !== file.byte_length || createHash("sha256").update(bytes).digest("hex") !== file.sha256) {
    throw new ApiError("SUBMISSION_OBJECT_INVALID");
  }
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { throw new ApiError("PREVIEW_UNAVAILABLE"); }
}
