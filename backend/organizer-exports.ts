import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import {
  maxExportBatches, submissionId, type ExportManifest, type ExportSelection, type ManifestBatch, type ManifestFile, type PreparedExport,
} from "../src/services/submissions/organizer-contracts";
import { activeActor, actorBindings, type Principal } from "./authorization";
import { ApiError } from "./http";
import { clock } from "./submission-policy";
import { fileSelection, type BatchRow, type FileRow } from "./submissions";

const uuid = z.string().regex(submissionId);
export const exportSelectionInput: z.ZodType<ExportSelection> = z.strictObject({
  exportId: uuid,
  batchIds: z.array(uuid).min(1).max(maxExportBatches).refine((ids) => new Set(ids).size === ids.length),
  includeTest: z.boolean().default(false),
});
export const exportOutcomeInput = z.strictObject({ outcome: z.enum(["completed", "failed"]) });

interface ExportRow {
  id: string;
  actor_id: string;
  batch_ids: string;
  receipt_ids: string;
  include_test: number;
  status: PreparedExport["status"];
  created_at: string;
}

function manifestBatch(batch: BatchRow, rows: FileRow[]): ManifestBatch {
  const files = rows.map((file): ManifestFile => {
    if (!file.object_key || !file.etag || !file.uploaded_at || !file.sha256 || !file.transport_status) {
      throw new ApiError("SUBMISSION_OBJECT_INVALID");
    }
    return {
      fileId: file.id, originalFilename: file.filename,
      relativePath: `${batch.team_id}/${batch.task}/${batch.id}/${file.filename}`,
      byteLength: file.byte_length, mediaType: file.media_type, sha256: file.sha256,
      uploadedAt: file.uploaded_at, transportStatus: file.transport_status,
    };
  });
  if (files.length !== batch.file_count || files.reduce((total, file) => total + file.byteLength, 0) !== batch.total_bytes) {
    throw new ApiError("SUBMISSION_OBJECT_INVALID");
  }
  if (new Set(files.map((file) => file.originalFilename.normalize("NFC").toLowerCase())).size !== files.length) {
    throw new ApiError("EXPORT_FILENAME_COLLISION");
  }
  return {
    teamId: batch.team_id, teamName: batch.receipt_team_name, eligibility: batch.eligibility, task: batch.task,
    batchId: batch.id, receiptId: batch.receipt_id, finalizedAt: batch.finalized_at, fileCount: batch.file_count,
    totalBytes: batch.total_bytes, validationStatus: batch.validation_status, evaluationStatus: batch.evaluation_status, files,
  };
}

export function exportManifest(batches: ManifestBatch[], exportId: string | null = null): ExportManifest {
  return { version: 1, exportId, exportedAt: null, selectedReceiptIds: batches.map((batch) => batch.receiptId), batches };
}

async function exportRow(db: D1Database, actor: Principal, id: string) {
  const row = await db.prepare("SELECT * FROM organizer_export WHERE id = ? AND actor_id = ?")
    .bind(id, actor.account.id).first<ExportRow>();
  if (!row) throw new ApiError("NOT_FOUND");
  return row;
}

export async function selectedBatches(db: D1Database, ids: string[], includeTest: boolean) {
  const list = JSON.stringify(ids);
  const [batches, files] = await db.batch<BatchRow | FileRow>([
    db.prepare(`SELECT * FROM submission_batch WHERE status = 'received' AND id IN (SELECT value FROM json_each(?))`).bind(list),
    db.prepare(`${fileSelection} JOIN submission_batch b ON b.id = f.batch_id
      WHERE b.status = 'received' AND f.removed_at IS NULL AND f.batch_id IN (SELECT value FROM json_each(?))
      ORDER BY f.rowid`).bind(list),
  ]);
  const byBatch = new Map((batches.results as BatchRow[]).map((row) => [row.id, row]));
  const byFile = Map.groupBy(files.results as FileRow[], (file) => file.batch_id);
  return ids.map((id) => {
    const batch = byBatch.get(id);
    if (!batch) throw new ApiError("NOT_FOUND");
    if (!includeTest && batch.eligibility === "test") throw new ApiError("FORBIDDEN");
    return manifestBatch(batch, byFile.get(id) ?? []);
  });
}

export async function prepareExport(db: D1Database, actor: Principal, selection: ExportSelection): Promise<PreparedExport> {
  const ids = [...selection.batchIds].sort();
  const batchIds = JSON.stringify(ids);
  const batches = await selectedBatches(db, ids, selection.includeTest);
  const manifest = exportManifest(batches, selection.exportId);
  const inserted = await db.prepare(`INSERT INTO organizer_export (id, actor_id, batch_ids, receipt_ids, include_test, created_at)
    SELECT ?, ?, ?, ?, ?, ${clock} WHERE ${activeActor} AND ? = (
      SELECT COUNT(*) FROM submission_batch WHERE id IN (SELECT value FROM json_each(?)) AND status = 'received'
        AND (? = 1 OR eligibility = 'competition')
    ) ON CONFLICT DO NOTHING RETURNING *`)
    .bind(selection.exportId, actor.account.id, batchIds, JSON.stringify(manifest.selectedReceiptIds), Number(selection.includeTest),
      ...actorBindings(actor), ids.length, batchIds, Number(selection.includeTest)).first<ExportRow>();
  const row = inserted ?? await exportRow(db, actor, selection.exportId);
  if (row.batch_ids !== batchIds || row.include_test !== Number(selection.includeTest)) throw new ApiError("EXPORT_CONFLICT");
  return { id: row.id, status: row.status, preparedAt: row.created_at, manifest };
}

export async function readPreparedExport(db: D1Database, actor: Principal, id: string): Promise<PreparedExport> {
  const row = await exportRow(db, actor, id);
  const batches = await selectedBatches(db, JSON.parse(row.batch_ids) as string[], Boolean(row.include_test));
  return { id, status: row.status, preparedAt: row.created_at, manifest: exportManifest(batches, id) };
}

export async function exportStatus(db: D1Database, actor: Principal, id: string) {
  return { id, status: (await exportRow(db, actor, id)).status };
}

export async function reportExport(db: D1Database, actor: Principal, id: string, outcome: "completed" | "failed") {
  const updated = await db.prepare(`UPDATE organizer_export SET status = ?
    WHERE id = ? AND actor_id = ? AND status <> 'completed' AND status <> ? AND ${activeActor} RETURNING status`)
    .bind(outcome, id, actor.account.id, outcome, ...actorBindings(actor)).first<{ status: PreparedExport["status"] }>();
  if (updated) return { id, status: updated.status };
  if (!(await db.prepare(`SELECT 1 WHERE ${activeActor}`).bind(...actorBindings(actor)).first())) throw new ApiError("SESSION_EXPIRED");
  return exportStatus(db, actor, id);
}
