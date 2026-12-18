import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import type { CreateSubmissionInput, SubmissionFileInput, SubmissionFormat, SubmissionPolicy } from "../src/services/submissions/contracts";
import { ApiError } from "./http";

export const competitionDeadline = "2026-12-18T07:00:00.000Z";

// During the Worker-first deadline extension rollout, in-flight requests can
// still see the previously approved D1 setting. The SQL window always uses
// the persisted cutoff. Organizer updates accept only the new deadline.
export function approvedProductionDeadline(value: unknown) {
  return value === competitionDeadline || value === "2026-12-18T04:00:00.000Z";
}
export const clock = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";
export const windowOpen = `s.enabled = 1 AND p.enabled = 1
  AND (s.opens_at IS NULL OR s.opens_at <= ${clock})
  AND (s.closes_at IS NULL OR s.closes_at > ${clock})
  AND EXISTS (SELECT 1 FROM submission_allowed_format WHERE task = p.task)`;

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
  select_latest: number;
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

type TaskFormat = SubmissionFormat & { task: PolicyTask["task"] };

// Check policy again inside the write, including drafts created before a policy change.
export const allowedFile = `EXISTS (
  SELECT 1 FROM submission_allowed_format fmt WHERE fmt.task = b.task
    AND fmt.media_type = f.media_type AND substr(f.filename_key, -length(fmt.extension)) = fmt.extension
)`;
export const compatibleDraft = `NOT EXISTS (
  SELECT 1 FROM submission_file f WHERE f.batch_id = b.id AND f.removed_at IS NULL AND NOT ${allowedFile}
)`;

export async function readSubmissionPolicy(db: D1Database): Promise<SubmissionPolicy> {
  const [settings, taskRows, formatRows] = await db.batch<Settings | PolicyTask | TaskFormat>([
    db.prepare("SELECT * FROM submission_settings WHERE id = 1"),
    db.prepare(`SELECT p.*, (${windowOpen}) AS available FROM submission_task_policy p CROSS JOIN submission_settings s`),
    db.prepare("SELECT task, extension, media_type AS mediaType FROM submission_allowed_format ORDER BY task, extension"),
  ]);
  const config = settings.results[0] as Settings | undefined;
  if (!config || taskRows.results.length !== submissionTask.options.length) throw new ApiError("SUBMISSION_UNAVAILABLE");
  const formats = formatRows.results as TaskFormat[];
  const format = ({ extension, mediaType }: SubmissionFormat) => ({ extension, mediaType });
  return {
    opensAt: config.opens_at, closesAt: config.closes_at, allowResubmissions: !!config.allow_resubmissions, selectLatest: !!config.select_latest,
    maxFileBytes: config.max_file_bytes, maxBatchBytes: config.max_batch_bytes, maxTeamBytes: config.max_team_bytes,
    concurrentUploads: config.parallel_uploads, draftTtlSeconds: config.draft_ttl_seconds,
    tasks: Object.fromEntries((taskRows.results as PolicyTask[]).map((row) => [
      row.task, {
        available: !!row.available, minFiles: row.min_files, maxFiles: row.max_files,
        formats: formats.filter((entry) => entry.task === row.task).map(format),
      },
    ])) as SubmissionPolicy["tasks"],
    formats: [...new Map(formats.map((entry) => [entry.extension, format(entry)])).values()],
  };
}

export function acceptsFile(formats: SubmissionFormat[], filename: string, mediaType: string) {
  return formats.some((format) => mediaType === format.mediaType && filename.toLowerCase().endsWith(format.extension));
}

export function checkedManifest(files: SubmissionFileInput[], policy: SubmissionPolicy, task: PolicyTask["task"]) {
  const manifest = files.map((file) => {
    const filenameKey = file.filename.normalize("NFC").toLowerCase();
    if (!acceptsFile(policy.tasks[task].formats, filenameKey, file.mediaType)) {
      throw new ApiError("UNSUPPORTED_SUBMISSION_FILE");
    }
    if (file.byteLength > policy.maxFileBytes) throw new ApiError("SUBMISSION_TOO_LARGE");
    return { ...file, filenameKey, id: crypto.randomUUID() };
  });
  if (new Set(manifest.map((file) => file.filenameKey)).size !== manifest.length) throw new ApiError("SUBMISSION_CONFLICT");
  return manifest;
}
