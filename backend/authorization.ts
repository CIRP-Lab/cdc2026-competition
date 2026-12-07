import type { AccountRow } from "./accounts";
import { absoluteSessionMs } from "./auth";
import { ApiError } from "./http";

export interface Principal {
  account: AccountRow;
  session: { token: string };
  headers: Headers;
}

export function requireReady(actor: Principal) {
  if (actor.account.mustChangePassword) throw new ApiError("PASSWORD_CHANGE_REQUIRED", actor.headers);
}

export function requireOrganizer(actor: Principal) {
  requireReady(actor);
  if (actor.account.role !== "organizer") throw new ApiError("FORBIDDEN", actor.headers);
}

export const activeActor = `EXISTS (
  SELECT 1 FROM portal_account p JOIN "session" s ON s.userId = p.user_id
  WHERE p.user_id = ? AND p.active = 1 AND p.credential_version = ?
    AND s.token = ? AND s.expiresAt > ? AND s.createdAt > ?
    AND p.role = ? AND p.team_id IS ?
)`;

export const actorBindings = (actor: Principal) => [
  actor.account.id, actor.account.version, actor.session.token, new Date().toISOString(),
  new Date(Date.now() - absoluteSessionMs).toISOString(), actor.account.role, actor.account.teamId,
];
