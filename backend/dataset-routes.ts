import { z } from "zod";
import type { DatasetStatus, OrganizerDatasets } from "../src/services/dataset/contracts";
import type { WorkerEnv } from "./auth";
import { requireOrganizer, type Principal } from "./authorization";
import { datasetIdSource, datasetObjectKey } from "./dataset-manifest";
import {
  completeInventory, datasetState, findRelease, listReleases, matchesFile, parseDatasetRange, publicFile,
  r2DatasetStorage, releaseFiles, setReleaseState, teamRelease, verifyDataset, type DatasetStorage,
} from "./datasets";
import { ApiError, body, downloadHeaders, json } from "./http";

type Action =
  | { kind: "status" }
  | { kind: "download"; fileId: string }
  | { kind: "organizer-list" }
  | { kind: "organizer-detail"; releaseId: string }
  | { kind: "verify"; releaseId: string }
  | { kind: "change"; releaseId: string }
  | { kind: "preview"; releaseId: string; fileId: string };

const participantPath = new RegExp(`^/api/dataset/files/(${datasetIdSource})$`);
const organizerPath = new RegExp(`^/api/admin/datasets/(${datasetIdSource})(?:/(verify|files)(?:/(${datasetIdSource}))?)?$`);
const changeInput = z.strictObject({ state: z.enum(["ready", "suspended"]), revision: z.number().int().nonnegative() });

export function matchDatasetRoute(method: string, path: string): Action | undefined {
  if (method === "GET" && path === "/api/dataset") return { kind: "status" };
  if (method === "GET" && path === "/api/admin/datasets") return { kind: "organizer-list" };
  const download = participantPath.exec(path);
  if (download && (method === "GET" || method === "HEAD")) return { kind: "download", fileId: download[1] };
  const match = organizerPath.exec(path);
  if (!match) return;
  const [, releaseId, action, fileId] = match;
  if (!action && method === "GET") return { kind: "organizer-detail", releaseId };
  if (!action && method === "PATCH") return { kind: "change", releaseId };
  if (action === "verify" && !fileId && method === "GET") return { kind: "verify", releaseId };
  if (action === "files" && fileId && (method === "GET" || method === "HEAD")) return { kind: "preview", releaseId, fileId };
}

async function sendFile(
  request: Request, actor: Principal, storage: DatasetStorage, file: Awaited<ReturnType<typeof releaseFiles>>[number],
) {
  const headers = downloadHeaders(file.mediaType, actor.headers, file.filename, file.sha256);
  const etag = `"${file.etag}"`;
  headers.set("Accept-Ranges", "bytes");
  headers.set("ETag", etag);
  const key = datasetObjectKey(file.releaseId, file.id);

  if (request.method === "HEAD") {
    const object = await storage.head(key);
    if (!object) throw new ApiError("DATASET_FILE_MISSING");
    if (!matchesFile(object, file)) throw new ApiError("DATASET_FILE_MISMATCH");
    headers.set("Content-Length", String(file.byteLength));
    return new Response(null, { headers });
  }

  const ifRange = request.headers.get("If-Range");
  const range = !ifRange || ifRange === etag ? parseDatasetRange(request.headers.get("Range"), file.byteLength) : undefined;
  if (range === null) {
    headers.set("Content-Range", `bytes */${file.byteLength}`);
    headers.delete("Content-Disposition");
    headers.delete("X-Content-SHA256");
    return new Response(null, { status: 416, headers });
  }
  const object = await storage.open(key, file.etag, range);
  if (!object) throw new ApiError("DATASET_FILE_MISSING");
  if (!object.body || !matchesFile(object, file)
    || (range && (object.range?.offset !== range.offset || object.range?.length !== range.length))) {
    await object.body?.cancel().catch(() => {});
    throw new ApiError("DATASET_FILE_MISMATCH");
  }
  if (range) headers.set("Content-Range", `bytes ${range.offset}-${range.offset + range.length - 1}/${file.byteLength}`);
  headers.set("Content-Length", String(range?.length ?? file.byteLength));
  return new Response(object.body, { status: range ? 206 : 200, headers });
}

async function routeDataset(request: Request, env: WorkerEnv, actor: Principal, action: Action) {
  const db = env.DB;
  const storage = env.DATASETS && r2DatasetStorage(env.DATASETS);
  const now = Date.now();
  const production = env.AUTH_LOCAL !== "true" && env.PORTAL_ENV !== "staging";
  if (action.kind === "status" || action.kind === "download") {
    const { role, teamId, eligibility } = actor.account;
    if (role !== "team" || !teamId || !eligibility) throw new ApiError("FORBIDDEN");
    const release = await teamRelease(db, eligibility);
    const state = datasetState(release, now, !!storage, production);
    const releaseAt = state !== "unavailable" && release && Number.isFinite(Date.parse(release.releaseAt)) ? release.releaseAt : null;
    if (!release || !storage || state !== "available") {
      if (action.kind === "download") throw new ApiError("DATASET_CLOSED");
      return json<DatasetStatus>({ state, releaseAt }, actor.headers);
    }
    const files = await releaseFiles(db, release.id);
    if (!completeInventory(release, files)) {
      if (action.kind === "download") throw new ApiError("DATASET_CLOSED");
      return json<DatasetStatus>({ state: "unavailable", releaseAt }, actor.headers);
    }
    if (action.kind === "status") {
      return json<DatasetStatus>({ state, releaseAt, release: {
        id: release.id, title: release.title, description: release.description, files: files.map(publicFile),
      } }, actor.headers);
    }
    const file = files.find(({ id }) => id === action.fileId);
    if (!file) throw new ApiError("NOT_FOUND");
    return sendFile(request, actor, storage, file);
  }

  requireOrganizer(actor);
  if (action.kind === "organizer-list") {
    const releases = (await listReleases(db)).map((row) => ({
      ...row, files: [], participantState: datasetState(row, now, !!storage, production),
    }));
    return json<OrganizerDatasets>({ storageConfigured: !!storage, releases }, actor.headers);
  }
  const release = await findRelease(db, action.releaseId);
  const files = await releaseFiles(db, release.id);
  if (action.kind === "organizer-detail") {
    return json({ ...release, participantState: datasetState(release, now, !!storage, production), files: files.map(publicFile) }, actor.headers);
  }
  if (action.kind === "change") {
    const input = await body(request, changeInput);
    if (input.revision !== release.revision) throw new ApiError("DATASET_CONFLICT");
    if (input.state === "ready") {
      if (!storage || datasetState({ ...release, state: "ready" }, now, !!storage, production) === "unavailable"
        || !(await verifyDataset(storage, release, files)).complete) throw new ApiError("DATASET_NOT_READY");
    }
    await setReleaseState(db, actor, release, input.state);
    return json({ ok: true }, actor.headers);
  }
  if (!storage) throw new ApiError("DATASET_UNAVAILABLE");
  if (action.kind === "verify") return json(await verifyDataset(storage, release, files), actor.headers);
  const file = files.find(({ id }) => id === action.fileId);
  if (!file) throw new ApiError("NOT_FOUND");
  return sendFile(request, actor, storage, file);
}

export async function handleDatasetRoute(request: Request, env: WorkerEnv, actor: Principal, action: Action) {
  try { return await routeDataset(request, env, actor, action); }
  catch (error) {
    throw new ApiError(error instanceof ApiError ? error.code : "DATASET_UNAVAILABLE", actor.headers);
  }
}
