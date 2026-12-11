import type { TeamListResponse, TeamProfileResponse, TestAccountResetResponse } from "../src/services/profile/contracts";
import type { WorkerEnv } from "./auth";
import { requireOrganizer, type Principal } from "./authorization";
import { ApiError, body, json, privateFile } from "./http";
import { normalizePhoto, photoUploadLimit } from "./image";
import { cleanRetiredPhotos, currentPhoto, removePhoto, replacePhoto } from "./photos";
import { listTeams, profileInput, readProfile, resetTestProfile, saveProfile } from "./profiles";
import { r2Storage } from "./storage";
import { cleanSubmissionObjects } from "./submission-uploads";

type ProfileAction =
  | { kind: "profile" | "save" | "photo" | "upload" | "remove" | "list" | "reset-test" }
  | { kind: "inspect" | "inspect-photo"; id: string };

export function matchProfileRoute(method: string, path: string): ProfileAction | undefined {
  if (path === "/api/team/profile") {
    if (method === "GET") return { kind: "profile" };
    if (method === "PUT") return { kind: "save" };
  }
  if (path === "/api/team/photo") {
    if (method === "GET") return { kind: "photo" };
    if (method === "PUT") return { kind: "upload" };
    if (method === "DELETE") return { kind: "remove" };
  }
  if (method === "POST" && path === "/api/admin/test-account/reset") return { kind: "reset-test" };
  if (method === "GET") {
    if (path === "/api/admin/teams") return { kind: "list" };
    const match = /^\/api\/admin\/teams\/([0-9a-f-]{36})(\/photo)?$/.exec(path);
    if (match) return { kind: match[2] ? "inspect-photo" : "inspect", id: match[1] };
  }
  return undefined;
}

function allowedTeam(actor: Principal) {
  const { role, teamId } = actor.account;
  if (role !== "team" || !teamId) throw new ApiError("FORBIDDEN", actor.headers);
  return teamId;
}

export async function handleProfileRoute(request: Request, env: WorkerEnv, actor: Principal, action: ProfileAction) {
  const db = env.DB;
  const limit = photoUploadLimit(env);
  const store = r2Storage(env.PHOTOS);
  const retention = Number(env.PHOTO_RETENTION_SECONDS ?? 0);
  if (!Number.isSafeInteger(retention) || retention < 0 || retention > 365 * 86_400) throw new ApiError("SERVICE_UNAVAILABLE");

  async function serve(teamId: string) {
    if (limit === null) throw new ApiError("FORBIDDEN", actor.headers);
    const metadata = await currentPhoto(db, teamId);
    if (!metadata) throw new ApiError("NOT_FOUND", actor.headers);
    const image = await store.get(metadata.object_key);
    if (!image) throw new ApiError("NOT_FOUND", actor.headers);
    return privateFile(image, metadata.media_type, actor.headers);
  }

  switch (action.kind) {
    case "profile":
      return json<TeamProfileResponse>({ profile: await readProfile(db, allowedTeam(actor), limit) }, actor.headers);
    case "save": {
      const teamId = allowedTeam(actor);
      const input = await body(request, profileInput, 256 * 1024);
      return json<TeamProfileResponse>({ profile: await saveProfile(db, actor, teamId, input, limit) }, actor.headers);
    }
    case "photo":
      return serve(allowedTeam(actor));
    case "upload":
    case "remove": {
      const teamId = allowedTeam(actor);
      if (limit === null) throw new ApiError("FORBIDDEN", actor.headers);
      if (action.kind === "upload") await replacePhoto(db, store, actor, teamId, () => normalizePhoto(request, limit), retention);
      else await removePhoto(db, store, actor, teamId, retention);
      return json<TeamProfileResponse>({ profile: await readProfile(db, teamId, limit) }, actor.headers);
    }
    case "list":
      requireOrganizer(actor);
      return json<TeamListResponse>({ teams: await listTeams(db) }, actor.headers);
    case "inspect":
      requireOrganizer(actor);
      return json<TeamProfileResponse>({ profile: await readProfile(db, action.id, limit) }, actor.headers);
    case "inspect-photo":
      requireOrganizer(actor);
      return serve(action.id);
    case "reset-test": {
      requireOrganizer(actor);
      const teamId = await resetTestProfile(db, actor, env.PORTAL_ENV === "production" ? "Test Team" : "Demo Test Team");
      await cleanRetiredPhotos(db, store, teamId, retention).catch(() => {});
      if (env.SUBMISSIONS) await cleanSubmissionObjects(db, env.SUBMISSIONS, teamId).catch(() => {});
      const cleanupPending = await db.prepare(`SELECT
        (SELECT COUNT(*) FROM team_photo_cleanup WHERE team_id = ?)
        + (SELECT COUNT(*) FROM submission_attempt a
          JOIN submission_file f ON f.id = a.file_id JOIN submission_batch b ON b.id = f.batch_id
          WHERE b.team_id = ? AND a.status = 'retired') AS pending`)
        .bind(teamId, teamId).first<number>("pending").catch(() => null);
      return json<TestAccountResetResponse>({ profile: await readProfile(db, teamId, limit), cleanupPending }, actor.headers);
    }
  }
}
