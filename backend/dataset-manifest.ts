import { z } from "zod";

export const firstCompetitionRelease = "2026-12-15T20:00:00.000Z";

// Input timestamps have already passed the canonical UTC manifest parser.
export function checkSchedule(release: Pick<DatasetManifest, "audience" | "releaseAt">, authorizedDelay?: string) {
  if (release.audience === "test") return;
  if (release.releaseAt < firstCompetitionRelease || release.releaseAt !== (authorizedDelay ?? firstCompetitionRelease)) {
    throw new Error("Check the approved competition schedule.");
  }
}

export const datasetIdSource = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
export const datasetId = new RegExp(`^${datasetIdSource}$`);
const id = z.string().regex(datasetId);
export const maxDatasetFiles = 32;
export const maxDatasetObjectSize = 5 * 1024 ** 4;
const filename = z.string().min(1).max(180).regex(/^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._()+-]*$/u)
  .refine((value) => value === value.trim() && !value.endsWith("."));
const releaseTime = z.iso.datetime().refine((value) => {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() ===
    (value.includes(".") ? value : value.replace("Z", ".000Z"));
}).transform((value) => new Date(value).toISOString());

export const datasetMetadata = z.strictObject({
  id, audience: z.enum(["competition", "test"]), title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).nullable(), releaseAt: releaseTime,
  expectedFiles: z.number().int().min(1).max(maxDatasetFiles),
});

export const datasetFileManifest = z.strictObject({
  id, filename,
  mediaType: z.string().max(100).regex(/^[a-z0-9][a-z0-9.+-]*\/[a-z0-9][a-z0-9.+-]*$/),
  byteLength: z.number().int().min(1).max(maxDatasetObjectSize),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  etag: z.string().regex(/^[a-f0-9]{32}(?:-[1-9]\d{0,4})?$/),
});

export const datasetManifest = datasetMetadata.extend({
  files: z.array(datasetFileManifest).min(1).max(maxDatasetFiles),
}).superRefine((manifest, ctx) => {
  if (manifest.files.length !== manifest.expectedFiles
    || new Set(manifest.files.map((file) => file.id)).size !== manifest.files.length
    || new Set(manifest.files.map((file) => file.filename.normalize("NFC").toLowerCase())).size !== manifest.files.length) {
    ctx.addIssue({ code: "custom", message: "The inventory must be complete with unique file IDs and filenames." });
  }
});
export type DatasetManifest = z.output<typeof datasetManifest>;

export const datasetObjectKey = (releaseId: string, fileId: string) => `datasets/${releaseId}/${fileId}`;
