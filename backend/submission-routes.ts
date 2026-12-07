import type { TeamEligibility } from "../src/services/auth/contracts";
import type { TeamSubmissions } from "../src/services/submissions/contracts";
import type { WorkerEnv } from "./auth";
import { requireOrganizer, type Principal } from "./authorization";
import { ApiError, body, json, privateFile } from "./http";
import { createInput, manifestInput, readSubmissionPolicy } from "./submission-policy";
import {
  abandonDraft, batchFiles, batchView, closeExpiredDrafts, finalizeBatch, readBatch,
  removeDraftFile, saveManifest, submissionHistory, teamDrafts,
} from "./submissions";
import { cleanSubmissionObjects, uploadFile } from "./submission-uploads";

const uuidPattern = "[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}";
const detail = new RegExp(`^/api/(admin/)?submissions/(${uuidPattern})(?:/(receipt|finalize|files)(?:/(${uuidPattern}))?)?$`);
const uuid = new RegExp(`^${uuidPattern}$`);

type Action =
  | { kind: "list" | "create"; admin: boolean }
  | { kind: "read" | "receipt" | "finalize" | "add" | "abandon"; id: string; admin: boolean }
  | { kind: "put" | "remove" | "download"; id: string; file: string; admin: boolean };

export function matchSubmissionRoute(method: string, path: string): Action | undefined {
  const admin = path.startsWith("/api/admin/");
  if (path === "/api/submissions" || path === "/api/admin/submissions") {
    if (method === "GET") return { kind: "list", admin };
    if (method === "POST" && !admin) return { kind: "create", admin };
  }
  const match = detail.exec(path);
  if (!match) return;
  const [, , id, part, file] = match;
  if (method === "GET") {
    if (!part) return { kind: "read", id, admin };
    if (part === "receipt" && !file) return { kind: "receipt", id, admin };
    if (part === "files" && file) return { kind: "download", id, file, admin };
  }
  if (admin) return;
  if (method === "POST" && !file) {
    if (part === "files") return { kind: "add", id, admin };
    if (part === "finalize") return { kind: "finalize", id, admin };
  }
  if (method === "PUT" && part === "files" && file) return { kind: "put", id, file, admin };
  if (method === "DELETE") {
    if (!part) return { kind: "abandon", id, admin };
    if (part === "files" && file) return { kind: "remove", id, file, admin };
  }
}

async function submit(request: Request, env: WorkerEnv, actor: Principal, action: Action) {
  if (env.AUTH_LOCAL !== "true" || !env.SUBMISSIONS) throw new ApiError("NOT_FOUND", actor.headers);
  const db = env.DB;
  const bucket = env.SUBMISSIONS;
  const { role, teamId } = actor.account;
  if (action.admin) requireOrganizer(actor);
  else if (role !== "team" || !teamId) throw new ApiError("FORBIDDEN", actor.headers);
  const owner = action.admin ? null : teamId;
  const result = <T>(value: T, status = 200) => json(value, actor.headers, status);
  const clean = (id: string) => cleanSubmissionObjects(db, bucket, id).catch(() => {});

  if (action.kind === "list") {
    const query = new URL(request.url).searchParams;
    const before = query.get("before");
    const scope = query.get("eligibility");
    if ([...query.keys()].some((key) => key !== "before" && !(action.admin && key === "eligibility"))
      || new Set(query.keys()).size !== query.size || (before !== null && !uuid.test(before))
      || (scope !== null && scope !== "test" && scope !== "competition")) throw new ApiError("INVALID_INPUT");
    const eligibility: TeamEligibility | null = action.admin ? scope ?? "competition" : null;
    const history = await submissionHistory(db, owner, eligibility, before);
    if (!owner) return result(history);
    return result<TeamSubmissions>({ ...history, policy: await readSubmissionPolicy(db), drafts: await teamDrafts(db, owner) });
  }

  if (action.kind === "create" && owner) {
    const input = await body(request, createInput, 16 * 1024);
    await closeExpiredDrafts(db, actor, owner);
    await clean(owner);
    return result({ batch: await saveManifest(db, actor, owner, input.task, input.files) }, 201);
  }
  if (!("id" in action)) throw new ApiError("NOT_FOUND");

  const batch = await readBatch(db, action.id, owner);
  switch (action.kind) {
    case "read":
      return result({ batch: await batchView(db, batch) });
    case "receipt": {
      if (batch.status !== "received") throw new ApiError("NOT_FOUND");
      const view = await batchView(db, batch);
      return result({ receipt: view.received!.receipt });
    }
    case "download": {
      if (batch.status !== "received") throw new ApiError("NOT_FOUND");
      const file = (await batchFiles(db, batch.id)).find((item) => item.id === action.file);
      if (!file?.object_key || !file.etag) throw new ApiError("NOT_FOUND");
      const object = await bucket.get(file.object_key, { onlyIf: { etagMatches: file.etag } });
      if (!object || !("body" in object) || object.size !== file.byte_length) throw new ApiError("NOT_FOUND");
      return privateFile(object.body as ReadableStream, "application/octet-stream", actor.headers, file.filename);
    }
  }

  if (!owner) throw new ApiError("FORBIDDEN");
  switch (action.kind) {
    case "add": {
      const input = await body(request, manifestInput, 16 * 1024);
      await closeExpiredDrafts(db, actor, owner);
      await clean(owner);
      return result({ batch: await saveManifest(db, actor, owner, batch.task, input.files, batch.id) });
    }
    case "put":
      await clean(owner);
      await uploadFile(request, db, bucket, actor, batch, action.file);
      return result({ batch: await batchView(db, await readBatch(db, batch.id, owner)) });
    case "remove":
      await removeDraftFile(db, actor, owner, batch.id, action.file);
      await clean(owner);
      return result({ batch: await batchView(db, await readBatch(db, batch.id, owner)) });
    case "finalize":
      return result({ submission: await finalizeBatch(db, bucket, actor, batch) });
    case "abandon":
      await abandonDraft(db, actor, owner, batch.id);
      await clean(owner);
      return result({ ok: true });
  }
}

export async function handleSubmissionRoute(request: Request, env: WorkerEnv, actor: Principal, action: Action) {
  try {
    return await submit(request, env, actor, action);
  } catch (error) {
    throw new ApiError(error instanceof ApiError ? error.code : "SUBMISSION_UNAVAILABLE", actor.headers);
  }
}
