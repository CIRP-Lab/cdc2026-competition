import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import {
  competitionTasks, submissionId, transferStates, validationStates,
  type CompetitionSettings, type CompetitionSettingsUpdate, type OrganizerOverview, type OrganizerSubmission, type OrganizerSubmissionList,
} from "../src/services/submissions/organizer-contracts";
import { activeActor, actorBindings, type Principal } from "./authorization";
import { ApiError } from "./http";
import { listTeams } from "./profiles";
import { clock, compatibleDraft, readSubmissionPolicy, submissionTask } from "./submission-policy";

const effectiveStatus = `CASE
  WHEN b.status = 'received' THEN 'received'
  WHEN b.status = 'abandoned' OR b.expires_at <= ${clock} THEN 'abandoned'
  WHEN EXISTS (SELECT 1 FROM submission_file f JOIN submission_attempt a ON a.file_id = f.id
    WHERE f.batch_id = b.id AND f.removed_at IS NULL AND a.status = 'writing' AND a.lease_until > ${clock}) THEN 'uploading'
  WHEN stats.file_count BETWEEN p.min_files AND p.max_files AND stats.file_count = stats.uploaded_files AND ${compatibleDraft} THEN 'ready'
  ELSE 'draft' END`;

const statsJoin = `JOIN submission_task_policy p ON p.task = b.task
  LEFT JOIN (
    SELECT batch_id, COUNT(*) AS file_count, SUM(byte_length) AS total_bytes, COUNT(attempt_id) AS uploaded_files
    FROM submission_file WHERE removed_at IS NULL GROUP BY batch_id
  ) stats ON stats.batch_id = b.id`;

const filtersSchema = z.strictObject({
  before: z.string().regex(submissionId).optional(),
  eligibility: z.enum(["competition", "test"]).default("competition"),
  team: z.string().regex(submissionId).optional(),
  task: submissionTask.optional(),
  status: z.enum(["all", ...transferStates]).default("received"),
  validation: z.enum(validationStates).optional(),
});

export async function organizerSubmissionList(db: D1Database, query: URLSearchParams): Promise<OrganizerSubmissionList> {
  if (new Set(query.keys()).size !== query.size) throw new ApiError("INVALID_INPUT");
  const parsed = filtersSchema.safeParse(Object.fromEntries(query));
  if (!parsed.success) throw new ApiError("INVALID_INPUT");
  const { before = null, team = null, task = null, status, validation = null, eligibility } = parsed.data;
  const limit = 25;
  const { results } = await db.prepare(`WITH listing AS (
    SELECT b.id, EXISTS(SELECT 1 FROM selected_submission chosen WHERE chosen.id=b.id) AS selected, b.team_id AS teamId, COALESCE(b.receipt_team_name, t.display_name) AS teamName, b.eligibility, b.task,
      ${effectiveStatus} AS status, b.finalized_at AS finalizedAt, b.receipt_id AS receiptId,
      COALESCE(b.file_count, stats.file_count, 0) AS fileCount, COALESCE(b.total_bytes, stats.total_bytes, 0) AS totalBytes,
      COALESCE(stats.uploaded_files, 0) AS uploadedFiles, b.validation_status AS validationStatus,
      b.evaluation_status AS evaluationStatus, COALESCE(b.finalized_at, b.created_at) AS sort_at
    FROM submission_batch b JOIN team t ON t.id = b.team_id ${statsJoin}
    WHERE b.status <> 'purged' AND b.eligibility = ?
      AND NOT EXISTS (SELECT 1 FROM scoring_excluded_team excluded WHERE excluded.team_id = b.team_id) AND (? IS NULL OR b.team_id = ?)
      AND (? IS NULL OR b.task = ?) AND (? IS NULL OR b.validation_status = ?)
      AND (? IS NULL OR (COALESCE(b.finalized_at, b.created_at), b.id) <
        (SELECT COALESCE(finalized_at, created_at), id FROM submission_batch WHERE id = ? AND eligibility = ?))
  )
  SELECT id, selected, teamId, teamName, eligibility, task, status, finalizedAt, receiptId, fileCount, totalBytes,
    uploadedFiles, validationStatus, evaluationStatus
  FROM listing WHERE (? = 'all' OR status = ?) ORDER BY sort_at DESC, id DESC LIMIT ?`)
    .bind(eligibility, team, team, task, task, validation, validation, before, before, eligibility, status, status, limit + 1)
    .all<Omit<OrganizerSubmission, "receipt">>();
  return {
    submissions: results.slice(0, limit).map((row) => ({
      ...row,
      receipt: row.receiptId && row.finalizedAt ? {
        id: row.receiptId, teamName: row.teamName, eligibility: row.eligibility, task: row.task, status: "received",
        finalizedAt: row.finalizedAt, fileCount: row.fileCount, totalBytes: row.totalBytes,
      } : null,
    })),
    next: results.length > limit ? results[limit - 1].id : null,
  };
}

const utcTime = z.iso.datetime({ precision: 3 }).refine((value) =>
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value);

export const settingsInput: z.ZodType<CompetitionSettingsUpdate> = z.strictObject({
  revision: z.union([z.literal(""), z.string().regex(submissionId)]),
  enabled: z.boolean(),
  closesAt: utcTime.nullable(),
  taskEnabled: z.strictObject({ detection: z.boolean(), tracking: z.boolean(), prediction: z.boolean() }),
});

async function configuration(db: D1Database) {
  const [settings, tasks] = await db.batch([
    db.prepare("SELECT revision, enabled, opens_at, closes_at FROM submission_settings WHERE id = 1"),
    db.prepare("SELECT task, enabled FROM submission_task_policy"),
  ]);
  const row = settings.results[0] as { revision: string; enabled: number; opens_at: string | null; closes_at: string | null } | undefined;
  if (!row) throw new ApiError("SUBMISSION_UNAVAILABLE");
  return {
    revision: row.revision, enabled: Boolean(row.enabled), opensAt: row.opens_at, closesAt: row.closes_at,
    taskEnabled: Object.fromEntries((tasks.results as { task: string; enabled: number }[]).map((task) => [task.task, Boolean(task.enabled)])) as CompetitionSettings["taskEnabled"],
  };
}

export async function organizerSettings(db: D1Database): Promise<CompetitionSettings> {
  const config = await configuration(db);
  return { ...config, policy: await readSubmissionPolicy(db) };
}

export async function changeOrganizerSettings(db: D1Database, actor: Principal, input: CompetitionSettingsUpdate) {
  const prior = await configuration(db);
  if (input.closesAt && prior.opensAt && input.closesAt <= prior.opensAt) throw new ApiError("INVALID_INPUT");
  const revision = crypto.randomUUID();
  const fields = [
    ...(prior.enabled !== input.enabled ? ["availability"] : []),
    ...(prior.closesAt !== input.closesAt ? ["deadline"] : []),
    ...competitionTasks.filter((task) => prior.taskEnabled[task] !== input.taskEnabled[task]),
  ];
  const [changed] = await db.batch([
    db.prepare(`UPDATE submission_settings SET enabled = ?, closes_at = ?, revision = ?
      WHERE id = 1 AND revision = ? AND (opens_at IS NULL OR ? IS NULL OR opens_at < ?) AND ${activeActor}
      RETURNING revision`).bind(Number(input.enabled), input.closesAt, revision, input.revision,
      input.closesAt, input.closesAt, ...actorBindings(actor)),
    db.prepare(`UPDATE submission_task_policy SET enabled = CASE task WHEN 'detection' THEN ?
      WHEN 'tracking' THEN ? WHEN 'prediction' THEN ? END
      WHERE EXISTS (SELECT 1 FROM submission_settings WHERE revision = ?)`)
      .bind(...competitionTasks.map((task) => Number(input.taskEnabled[task])), revision),
    db.prepare(`INSERT INTO organizer_operation (actor_id, operation, target, outcome, created_at)
      SELECT ?, 'competition_settings', ?, 'applied', ${clock}
      WHERE EXISTS (SELECT 1 FROM submission_settings WHERE revision = ?)`)
      .bind(actor.account.id, fields.join(",") || "competition-settings", revision),
  ]);
  if (!changed.results.length) {
    if (!(await db.prepare(`SELECT 1 WHERE ${activeActor}`).bind(...actorBindings(actor)).first())) throw new ApiError("SESSION_EXPIRED");
    throw new ApiError("SETTINGS_CONFLICT");
  }
  return organizerSettings(db);
}

export async function organizerOverview(db: D1Database): Promise<OrganizerOverview> {
  const [teams, settings, { results }] = await Promise.all([
    listTeams(db),
    organizerSettings(db),
    db.prepare(`SELECT t.id AS teamId, task.task AS task,
      (SELECT COUNT(*) FROM submission_batch WHERE team_id = t.id AND task = task.task AND status = 'received') AS finalized,
      latest.finalized_at AS latestFinalizedAt, latest.validation_status AS latestValidationStatus,
      CASE WHEN draft.id IS NULL THEN NULL ELSE draft.state END AS draftStatus
      FROM team t CROSS JOIN submission_task_policy task
      LEFT JOIN submission_batch latest ON latest.id = (
        SELECT id FROM submission_batch WHERE team_id = t.id AND task = task.task AND status = 'received'
        ORDER BY finalized_at DESC, id DESC LIMIT 1
      )
      LEFT JOIN (
        SELECT b.id, b.team_id, b.task, ${effectiveStatus} AS state
        FROM submission_batch b ${statsJoin} WHERE b.status = 'draft' AND b.expires_at > ${clock}
      ) draft ON draft.team_id = t.id AND draft.task = task.task`)
      .all<OrganizerOverview["teams"][number]["activity"][number] & { teamId: string }>(),
  ]);
  return {
    settings,
    teams: teams.map((team) => ({
      ...team, activity: results.filter((row) => row.teamId === team.id).map(({ task, finalized, latestFinalizedAt, draftStatus, latestValidationStatus }) =>
        ({ task, finalized, latestFinalizedAt, draftStatus, latestValidationStatus })),
    })),
  };
}
