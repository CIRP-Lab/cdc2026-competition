import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import type { CreateSubmissionInput, SubmissionFileInput, SubmissionPolicy } from "../src/services/submissions/contracts";
import { ApiError } from "./http";

export const clock = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";
export const windowOpen = `s.enabled = 1 AND p.enabled = 1
  AND (s.opens_at IS NULL OR s.opens_at <= ${clock})
  AND (s.closes_at IS NULL OR s.closes_at > ${clock})
  AND EXISTS (SELECT 1 FROM submission_format WHERE media_type = 'application/json')`;

export const submissionTask = z.enum(["detection", "tracking", "prediction"]);
const fileInput: z.ZodType<SubmissionFileInput> = z.strictObject({
  filename: z.string().max(160).regex(/^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._()-]*$/u),
  byteLength: z.number().int().positive(),
  mediaType: z.string().max(80),
});
export const manifestInput = z.strictObject({ files: z.array(fileInput).min(1).max(20) });
export const createInput: z.ZodType<CreateSubmissionInput> = manifestInput.extend({ task: submissionTask });

interface Settings {
  opens_at: string | null;
  closes_at: string | null;
  allow_resubmissions: number;
  max_file_bytes: number;
  max_batch_bytes: number;
  max_team_bytes: number;
  parallel_uploads: number;
  draft_ttl_seconds: number;
}

type PolicyTask = {
  task: z.infer<typeof submissionTask>;
  available: number;
  min_files: number;
  max_files: number;
};

export async function readSubmissionPolicy(db: D1Database): Promise<SubmissionPolicy> {
  const [settings, taskRows, formatRows] = await db.batch<Settings | PolicyTask | { extension: string; mediaType: string }>([
    db.prepare("SELECT * FROM submission_settings WHERE id = 1"),
    db.prepare(`SELECT p.*, (${windowOpen}) AS available FROM submission_task_policy p CROSS JOIN submission_settings s`),
    db.prepare("SELECT extension, media_type AS mediaType FROM submission_format WHERE media_type = 'application/json'"),
  ]);
  const config = settings.results[0] as Settings | undefined;
  if (!config || taskRows.results.length !== submissionTask.options.length) throw new ApiError("SUBMISSION_UNAVAILABLE");
  return {
    opensAt: config.opens_at, closesAt: config.closes_at, allowResubmissions: !!config.allow_resubmissions,
    maxFileBytes: config.max_file_bytes, maxBatchBytes: config.max_batch_bytes, maxTeamBytes: config.max_team_bytes,
    concurrentUploads: config.parallel_uploads, draftTtlSeconds: config.draft_ttl_seconds,
    tasks: Object.fromEntries((taskRows.results as PolicyTask[]).map((row) => [
      row.task, { available: !!row.available, minFiles: row.min_files, maxFiles: row.max_files },
    ])) as SubmissionPolicy["tasks"],
    formats: formatRows.results as SubmissionPolicy["formats"],
  };
}

export function checkedManifest(files: SubmissionFileInput[], policy: SubmissionPolicy) {
  const manifest = files.map((file) => {
    const filename = file.filename.normalize("NFC");
    const filenameKey = filename.toLowerCase();
    if (!policy.formats.some((format) => file.mediaType === format.mediaType && filenameKey.endsWith(format.extension))) {
      throw new ApiError("UNSUPPORTED_SUBMISSION_FILE");
    }
    if (file.byteLength > policy.maxFileBytes) throw new ApiError("SUBMISSION_TOO_LARGE");
    return { ...file, filename, filenameKey, id: crypto.randomUUID() };
  });
  if (new Set(manifest.map((file) => file.filenameKey)).size !== manifest.length) throw new ApiError("SUBMISSION_CONFLICT");
  return manifest;
}
