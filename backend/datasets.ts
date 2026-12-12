import type { D1Database, R2Bucket, R2Object } from "@cloudflare/workers-types";
import type { TeamEligibility } from "../src/services/auth/contracts";
import type { DatasetFile, DatasetRelease, DatasetState, DatasetVerification } from "../src/services/dataset/contracts";
import { activeActor, actorBindings, type Principal } from "./authorization";
import { firstCompetitionRelease, datasetManifest, datasetMetadata, datasetObjectKey } from "./dataset-manifest";
import { ApiError } from "./http";

type ReleaseRow = Omit<DatasetRelease, "files" | "participantState">;
type FileRow = DatasetFile & { releaseId: string; etag: string };
const releaseColumns = "id, title, description, audience, release_at AS releaseAt, state, expected_files AS expectedFiles, revision";
const fileColumns = "id, release_id AS releaseId, filename, media_type AS mediaType, byte_length AS byteLength, sha256, etag";

export function datasetState(release: ReleaseRow | null, now: number, configured: boolean, production = false): DatasetState {
  if (!configured) return "unavailable";
  if (!release) return "pending";
  const metadata = datasetMetadata.safeParse({
    id: release.id, title: release.title, description: release.description, audience: release.audience,
    releaseAt: release.releaseAt, expectedFiles: release.expectedFiles,
  });
  if (!metadata.success || !Number.isFinite(now) || release.state === "suspended") return "unavailable";
  if (production && release.audience === "competition" && metadata.data.releaseAt < firstCompetitionRelease) return "unavailable";
  if (release.state === "draft") return "pending";
  return now >= Date.parse(metadata.data.releaseAt) ? "available" : "scheduled";
}

export async function teamRelease(db: D1Database, audience: TeamEligibility) {
  return db.prepare(`SELECT ${releaseColumns} FROM dataset_release WHERE audience = ?
    ORDER BY CASE state WHEN 'ready' THEN 0 WHEN 'suspended' THEN 1 ELSE 2 END, updated_at DESC, id DESC LIMIT 1`)
    .bind(audience).first<ReleaseRow>();
}

export async function findRelease(db: D1Database, id: string) {
  const release = await db.prepare(`SELECT ${releaseColumns} FROM dataset_release WHERE id = ?`).bind(id).first<ReleaseRow>();
  if (!release) throw new ApiError("NOT_FOUND");
  return release;
}

export async function listReleases(db: D1Database) {
  const { results } = await db.prepare(`SELECT ${releaseColumns} FROM dataset_release
    ORDER BY CASE state WHEN 'ready' THEN 0 WHEN 'suspended' THEN 1 ELSE 2 END, updated_at DESC, id DESC LIMIT 16`).all<ReleaseRow>();
  return results;
}

export async function releaseFiles(db: D1Database, releaseId: string) {
  return (await db.prepare(`SELECT ${fileColumns} FROM dataset_file WHERE release_id = ? ORDER BY filename LIMIT 33`)
    .bind(releaseId).all<FileRow>()).results;
}

export function publicFile({ id, filename, mediaType, byteLength, sha256 }: FileRow): DatasetFile {
  return { id, filename, mediaType, byteLength, sha256 };
}

export function completeInventory(release: ReleaseRow, files: FileRow[]) {
  const { id, audience, title, description, releaseAt, expectedFiles } = release;
  return files.every((file) => file.releaseId === id) && datasetManifest.safeParse({
    id, audience, title, description, releaseAt, expectedFiles,
    files: files.map((file) => ({ ...publicFile(file), etag: file.etag })),
  }).success;
}

export interface DatasetStorage {
  head(key: string): Promise<DatasetObject | null>;
  open(key: string, etag: string, range?: { offset: number; length: number }): Promise<(DatasetObject & { body?: ReadableStream }) | null>;
}

interface DatasetObject {
  size: number;
  etag: string;
  sha256: string | undefined;
  storedChecksum: string | undefined;
  range?: { offset?: number; length?: number; suffix?: number };
}

function objectMetadata(object: R2Object): DatasetObject {
  return {
    size: object.size, etag: object.etag, range: object.range,
    sha256: object.customMetadata?.sha256, storedChecksum: object.checksums.toJSON().sha256,
  };
}

export function r2DatasetStorage(bucket: R2Bucket): DatasetStorage {
  return {
    async head(key) {
      const object = await bucket.head(key);
      return object && objectMetadata(object);
    },
    async open(key, etag, range) {
      const object = await bucket.get(key, { onlyIf: { etagMatches: etag }, range });
      if (!object) return null;
      return { ...objectMetadata(object), ...("body" in object ? { body: object.body as ReadableStream } : {}) };
    },
  };
}

export function matchesFile(object: DatasetObject, file: FileRow) {
  return object.size === file.byteLength && object.etag === file.etag
    && object.sha256 === file.sha256 && (!object.storedChecksum || object.storedChecksum === file.sha256);
}

export async function verifyDataset(storage: DatasetStorage, release: ReleaseRow, files: FileRow[]): Promise<DatasetVerification> {
  const verified: DatasetVerification["files"] = [];
  // Complete in bounded groups, including buckets accessed from a Free Worker.
  for (let index = 0; index < files.length; index += 4) {
    const batch = await Promise.all(files.slice(index, index + 4).map(async (file): Promise<DatasetVerification["files"][number]> => {
      try {
        const object = await storage.head(datasetObjectKey(release.id, file.id));
        return { id: file.id, state: !object ? "missing" : matchesFile(object, file) ? "verified" : "mismatch" };
      } catch { return { id: file.id, state: "unavailable" }; }
    }));
    verified.push(...batch);
  }
  return { complete: completeInventory(release, files) && verified.every(({ state }) => state === "verified"), files: verified };
}

export async function setReleaseState(db: D1Database, actor: Principal, release: ReleaseRow, state: "ready" | "suspended") {
  const current = new Date().toISOString();
  const [change] = await db.batch([
    db.prepare(`UPDATE dataset_release SET state = ?, revision = revision + 1, updated_at = ?
      WHERE id = ? AND revision = ? AND state <> ? AND ${activeActor}
        AND (? = 'suspended' AND state = 'ready' OR ? = 'ready' AND NOT EXISTS (
          SELECT 1 FROM dataset_release AS active WHERE active.state = 'ready' AND active.audience = dataset_release.audience
        )) RETURNING id`)
      .bind(state, current, release.id, release.revision, state, ...actorBindings(actor), state, state),
    db.prepare(`INSERT INTO organizer_operation (actor_id, operation, target, outcome, created_at)
      SELECT ?, 'dataset_release', ?, ?, ? WHERE changes() = 1`)
      .bind(actor.account.id, release.id, state, current),
  ]);
  if (!change.results.length) {
    if (!(await db.prepare(`SELECT 1 WHERE ${activeActor}`).bind(...actorBindings(actor)).first())) throw new ApiError("SESSION_EXPIRED");
    throw new ApiError("DATASET_CONFLICT");
  }
}

export function parseDatasetRange(header: string | null, size: number) {
  if (!header) return undefined;
  const match = /^bytes=(\d{0,16})-(\d{0,16})$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const first = Number(match[1]);
  const last = Number(match[2]);
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last)) return null;
  if (!match[1]) {
    if (last === 0) return null;
    const length = Math.min(last, size);
    return { offset: size - length, length };
  }
  if (first >= size || (match[2] && last < first)) return null;
  const end = match[2] ? Math.min(last, size - 1) : size - 1;
  return { offset: first, length: end - first + 1 };
}
