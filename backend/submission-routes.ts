import {
  competitionSettingsApi, organizerSubmissionApi, submissionIdPattern, submissionId as uuid,
} from "../src/services/submissions/organizer-contracts";
import type { TeamSubmissions } from "../src/services/submissions/contracts";
import type { WorkerEnv } from "./auth";
import { requireOrganizer, type Principal } from "./authorization";
import { ApiError, body, json } from "./http";
import { downloadSubmission, previewSubmission } from "./submission-downloads";
import { changeOrganizerSettings, organizerOverview, organizerSettings, organizerSubmissionList, settingsInput } from "./organizer-queries";
import {
  exportManifest, exportOutcomeInput, exportSelectionInput, exportStatus, prepareExport, readPreparedExport, reportExport, selectedBatches,
} from "./organizer-exports";
import { allowsFixtureStorage, closeSubmissionPolicy } from "./portal-environment";
import { approvedProductionDeadline, competitionDeadline, createInput, manifestInput, readSubmissionPolicy } from "./submission-policy";
import {
  abandonDraft, batchFiles, batchView, closeExpiredDrafts, finalizeBatch, readBatch,
  removeDraftFile, saveManifest, submissionHistory, teamDrafts,
} from "./submissions";
import { cleanSubmissionObjects, uploadFile } from "./submission-uploads";

const detail = new RegExp(`^/api/(admin/)?submissions/(${submissionIdPattern})(?:/(receipt|finalize|files)(?:/(${submissionIdPattern}))?)?$`);
const exportRoute = new RegExp(`^${organizerSubmissionApi}/export/(${submissionIdPattern})(/status)?$`);
const manifestRoute = new RegExp(`^${organizerSubmissionApi}/(${submissionIdPattern})/manifest$`);
const previewRoute = new RegExp(`^${organizerSubmissionApi}/(${submissionIdPattern})/files/(${submissionIdPattern})/preview$`);

type Action =
  | { kind: "list" | "create"; admin: boolean }
  | { kind: "settings" | "update-settings" | "overview" | "prepare-export"; admin: true }
  | { kind: "read-export" | "export-status" | "report-export" | "manifest"; admin: true; id: string }
  | { kind: "read" | "receipt" | "finalize" | "add" | "abandon"; id: string; admin: boolean }
  | { kind: "put" | "remove" | "download" | "preview"; id: string; file: string; admin: boolean };

export function matchSubmissionRoute(method: string, path: string): Action | undefined {
  const admin = path.startsWith("/api/admin/");
  if (admin) {
    if (path === competitionSettingsApi) {
      if (method === "GET") return { kind: "settings", admin };
      if (method === "PATCH") return { kind: "update-settings", admin };
    }
    if (method === "POST" && path === `${organizerSubmissionApi}/export`) return { kind: "prepare-export", admin };
    if (method === "GET" && path === `${organizerSubmissionApi}/overview`) return { kind: "overview", admin };
    const job = exportRoute.exec(path);
    if (job) {
      if (method === "GET") return { kind: job[2] ? "export-status" : "read-export", admin, id: job[1] };
      if (!job[2] && method === "PATCH") return { kind: "report-export", admin, id: job[1] };
    }
    if (method === "GET") {
      const manifest = manifestRoute.exec(path);
      if (manifest) return { kind: "manifest", admin, id: manifest[1] };
      const preview = previewRoute.exec(path);
      if (preview) return { kind: "preview", admin, id: preview[1], file: preview[2] };
    }
  }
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
  const collectionAccess = allowsFixtureStorage(env) || (env.PORTAL_ENV === "production" && env.SUBMISSION_ACCESS === "enabled");
  if ((!collectionAccess && env.PORTAL_ENV !== "production") || !env.SUBMISSIONS) throw new ApiError("NOT_FOUND", actor.headers);
  const db = env.DB;
  const bucket = env.SUBMISSIONS;
  const { role, teamId } = actor.account;
  if (action.admin) requireOrganizer(actor);
  else if (role !== "team" || !teamId) throw new ApiError("FORBIDDEN", actor.headers);
  const owner = action.admin ? null : teamId;
  const result = <T>(value: T, status = 200) => json(value, actor.headers, status);
  const clean = (id: string) => cleanSubmissionObjects(db, bucket, id).catch(() => {});

  if (!collectionAccess && !["list", "overview", "settings", "read", "receipt"].includes(action.kind)) {
    throw new ApiError("SUBMISSIONS_CLOSED", actor.headers);
  }
  // Production admits writes only with the committee deadline persisted in D1.
  // The D1 write itself compares the server clock, including during finalization.
  const production = env.PORTAL_ENV === "production";
  if (production && ["create", "add", "put", "finalize"].includes(action.kind)
    && !approvedProductionDeadline(await db.prepare("SELECT closes_at FROM submission_settings WHERE id=1").first("closes_at"))) {
    throw new ApiError("SUBMISSIONS_CLOSED", actor.headers);
  }
  const settingsView = (settings: Awaited<ReturnType<typeof organizerSettings>>) => collectionAccess ? settings
    : { ...settings, enabled: false, collectionLocked: true, policy: closeSubmissionPolicy(settings.policy) };
  switch (action.kind) {
    case "overview": {
      const overview = await organizerOverview(db);
      return result({ ...overview, settings: settingsView(overview.settings) });
    }
    case "settings": return result(settingsView(await organizerSettings(db)));
    case "update-settings": {
      const input = await body(request, settingsInput);
      if (production && input.closesAt !== competitionDeadline) throw new ApiError("INVALID_INPUT");
      return result(await changeOrganizerSettings(db, actor, input));
    }
    case "prepare-export": return result(await prepareExport(db, actor, await body(request, exportSelectionInput)));
    case "read-export": return result(await readPreparedExport(db, actor, action.id));
    case "export-status": return result(await exportStatus(db, actor, action.id));
    case "report-export": return result(await reportExport(db, actor, action.id, (await body(request, exportOutcomeInput)).outcome));
    case "manifest": return result(exportManifest(await selectedBatches(db, [action.id], true)));
    case "list": {
      const query = new URL(request.url).searchParams;
      if (!owner) {
        const { closesAt, selectLatest } = await readSubmissionPolicy(db);
        return result({ ...await organizerSubmissionList(db, query), closesAt, selectLatest });
      }
      const before = query.get("before");
      if (query.size > (before === null ? 0 : 1) || (before !== null && !uuid.test(before))) throw new ApiError("INVALID_INPUT");
      const history = await submissionHistory(db, owner, null, before);
      const policy = await readSubmissionPolicy(db);
      const selected = await db.prepare("SELECT task,receipt_id FROM selected_submission WHERE team_id=?")
        .bind(owner).all<{task:string;receipt_id:string}>();
      return result<TeamSubmissions>({ ...history,
        selectedReceipts: Object.fromEntries(selected.results.map(row => [row.task, row.receipt_id])),
        syntheticOnly: env.PORTAL_ENV !== "production" || actor.account.eligibility !== "competition", policy: collectionAccess ? policy : closeSubmissionPolicy(policy),
        drafts: collectionAccess ? await teamDrafts(db, owner) : [] });
    }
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
      return result({ batch: await batchView(db, batch), ...(action.admin ? { teamId: batch.team_id } : {}) });
    case "receipt": {
      if (batch.status !== "received") throw new ApiError("NOT_FOUND");
      const view = await batchView(db, batch);
      return result({ receipt: view.received!.receipt });
    }
    case "preview":
    case "download": {
      if (batch.status !== "received") throw new ApiError("NOT_FOUND");
      const file = (await batchFiles(db, batch.id)).find((item) => item.id === action.file);
      if (!file) throw new ApiError("NOT_FOUND");
      return action.kind === "preview" ? result({ text: await previewSubmission(bucket, file) })
        : downloadSubmission(bucket, file, actor.headers);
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
