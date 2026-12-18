import { manageResults, published } from "./results";
import type { D1Database } from "@cloudflare/workers-types";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  maximumPasswordLength, minimumPasswordLength, type AccountListResponse, type AccountResponse,
  type LoginRequest, type PasswordChangeRequest, type StatusRequest, type TemporaryPasswordResponse,
} from "../src/services/auth/contracts";
import { accountById, accountByIdentifier, accountBySession, accountView, audit, listAccounts, type AccountRow } from "./accounts";
import { absoluteSessionMs, configureAuth, type WorkerEnv } from "./auth";
import { accessKeyPattern, credentialCodec, credentialEmail, issueAccessKey, temporaryPassword, validAccessKeyOffer } from "./credentials";
import { ApiError, body, errorResponse, json } from "./http";
import { activeActor, actorBindings, requireOrganizer, requireReady, type Principal } from "./authorization";
import { handleDatasetRoute, matchDatasetRoute } from "./dataset-routes";
import { matchProfileRoute, handleProfileRoute } from "./profile-routes";
import { formatChecks } from "./format-checks";
import { checksPath } from "../src/services/submissions/checks";
import { matchSubmissionRoute, handleSubmissionRoute } from "./submission-routes";

const password = z.string().min(1).max(maximumPasswordLength);
const loginBody: z.ZodType<LoginRequest> = z.strictObject({
  identifier: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{2,31}$/),
  password,
});
const changeBody: z.ZodType<PasswordChangeRequest> = z.strictObject({
  currentPassword: password,
  newPassword: z.string().min(minimumPasswordLength).max(maximumPasswordLength),
});
const managedChangeBody = z.strictObject({
  currentPassword: z.string().regex(accessKeyPattern),
  newPassword: z.string().regex(accessKeyPattern),
  proof: z.string().max(80),
});
const statusBody: z.ZodType<StatusRequest> = z.strictObject({ active: z.boolean() });
const accountAction = /^\/api\/admin\/accounts\/([a-z0-9-]{1,64})\/(reset-password|status)$/;

type Auth = ReturnType<typeof configureAuth>;

const sessionCookie = /(?:^|;\s*)(?:__Secure-)?cdc_auth\.session_token=/;

async function throttle(db: D1Database, identifier: string) {
  async function consume(bucket: string, window: number, maximum: number) {
    const now = Date.now();
    const result = await db.prepare(`
      INSERT INTO login_attempt (bucket, window_start, attempts) VALUES (?, ?, 1)
      ON CONFLICT(bucket) DO UPDATE SET
      attempts = CASE WHEN window_start <= ? THEN 1 ELSE MIN(attempts + 1, ?) END,
      window_start = CASE WHEN window_start <= ? THEN excluded.window_start ELSE window_start END
      RETURNING attempts
    `).bind(bucket, now, now - window, maximum + 1, now - window).first<number>("attempts");
    if (result === null || result > maximum) throw new ApiError("RATE_LIMITED");
  }
  await consume("global", 60_000, 60);
  await db.prepare("DELETE FROM login_attempt WHERE window_start < ?").bind(Date.now() - 600_000).run();
  await consume(createHash("sha256").update(identifier).digest("hex"), 600_000, 8);
}

async function startSession(
  auth: Auth, db: D1Database, expected: AccountRow, passwordValue: string, headers: Headers,
): Promise<Response> {
  const response = await auth.api.signInEmail({
    headers,
    body: { email: credentialEmail(expected.identifier), password: passwordValue },
    asResponse: true,
  });
  if (!response.ok) {
    if (response.status >= 500) throw new ApiError("SERVICE_UNAVAILABLE");
    throw new ApiError("INVALID_CREDENTIALS");
  }
  const { token } = await response.json() as { token: string };
  const current = await accountById(db, expected.id);
  if (!current?.active || current.version !== expected.version) {
    await db.prepare('DELETE FROM "session" WHERE token = ?').bind(token).run();
    throw new ApiError("INVALID_CREDENTIALS");
  }
  return json<AccountResponse>({ account: accountView(current) }, response.headers);
}

async function principal(auth: Auth, db: D1Database, headers: Headers): Promise<Principal> {
  const session = await auth.api.getSession({ headers, returnHeaders: true });
  const identity = session.response;
  if (!identity) {
    throw new ApiError(sessionCookie.test(headers.get("cookie") ?? "") ? "SESSION_EXPIRED" : "AUTHENTICATION_REQUIRED", session.headers);
  }
  const current = await accountBySession(db, identity.user.id, identity.session.token);
  if (!current?.active || Date.now() - new Date(identity.session.createdAt).getTime() >= absoluteSessionMs) {
    const signedOut = await auth.api.signOut({ headers, asResponse: true });
    throw new ApiError("SESSION_EXPIRED", signedOut.headers);
  }
  return { account: current, session: identity.session, headers: session.headers };
}

async function changePassword(request: Request, auth: Auth, env: WorkerEnv, actor: Principal) {
  const db = env.DB;
  const managed = !!env.PORTAL_ENV;
  const codec = credentialCodec(managed);
  const input = managed ? await body(request, managedChangeBody) : await body(request, changeBody);
  const { currentPassword, newPassword } = input;
  if ("proof" in input && !validAccessKeyOffer(env.AUTH_SECRET, [actor.account.id, actor.account.version], newPassword, input.proof as string)) {
    throw new ApiError("INVALID_INPUT", actor.headers);
  }
  if (currentPassword === newPassword) throw new ApiError("INVALID_INPUT");
  const oldHash = await db.prepare('SELECT password FROM "account" WHERE providerId = ? AND userId = ?')
    .bind("credential", actor.account.id).first<string>("password");
  if (!oldHash || !await codec.verify({ hash: oldHash, password: currentPassword })) {
    throw new ApiError("INVALID_CREDENTIALS", actor.headers);
  }
  const nextHash = await codec.hash(newPassword);
  const [updated] = await db.batch([
    db.prepare(`UPDATE "account" SET password = ?, updatedAt = ?
      WHERE providerId = 'credential' AND userId = ? AND password = ? AND ${activeActor} RETURNING id`)
      .bind(nextHash, new Date().toISOString(), actor.account.id, oldHash, ...actorBindings(actor)),
    audit(db, "password_changed", actor.account.id, null, true),
  ]);
  if (updated.results.length !== 1) throw new ApiError("SESSION_EXPIRED");
  return startSession(auth, db, { ...actor.account, version: actor.account.version + 1 }, newPassword, new Headers());
}

async function resetPassword(env: WorkerEnv, actor: Principal, target: AccountRow) {
  const db = env.DB;
  const issued = temporaryPassword();
  const hash = await credentialCodec(!!env.PORTAL_ENV).hash(issued);
  const now = new Date().toISOString();
  const [updated] = await db.batch([
    db.prepare(`UPDATE "account" SET password = ?, updatedAt = ?
      WHERE userId = ? AND providerId = 'credential' AND ${activeActor}
        AND EXISTS (SELECT 1 FROM portal_account WHERE user_id = ? AND credential_version = ?) RETURNING id`)
      .bind(hash, now, target.id, ...actorBindings(actor), target.id, target.version),
    db.prepare("UPDATE portal_account SET must_change_password = 1 WHERE user_id = ? AND changes() = 1").bind(target.id),
    audit(db, "password_reset", actor.account.id, target.id, true),
  ]);
  if (updated.results.length !== 1) throw new ApiError("INVALID_INPUT", actor.headers);
  return json<TemporaryPasswordResponse>({ temporaryPassword: issued }, actor.headers);
}

async function route(request: Request, env: WorkerEnv): Promise<Response> {
  const url = new URL(request.url);
  const { pathname: path } = url;
  const { method } = request;
  if (method === "GET" && path === "/api/results") return published(env);
  const results = path === "/api/admin/results" && (method === "GET" || method === "POST");
  const submissionAction = matchSubmissionRoute(method, path);
  const datasetAction = matchDatasetRoute(method, path);
  if (url.search && submissionAction?.kind !== "list") throw new ApiError("INVALID_INPUT");
  if (method !== "GET" && !(method === "HEAD" && datasetAction) && request.headers.get("origin") !== env.AUTH_ORIGIN) {
    throw new ApiError("FORBIDDEN");
  }
  if (method === "GET" && path === "/api/health") {
    await env.DB.prepare("SELECT 1 FROM portal_account LIMIT 1").first();
    return json({ ok: true });
  }
  const db = env.DB;
  const auth = configureAuth(env);
  // The library's routes are server-only. Only forward the cookie and the verified browser origin.
  const headers = new Headers();
  for (const name of ["cookie", "origin"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  if (method === "POST" && path === "/api/auth/login") {
    const credentials = await body(request, loginBody);
    await throttle(db, credentials.identifier);
    const expected = await accountByIdentifier(db, credentials.identifier);
    if (!expected?.active || (env.PORTAL_ENV && !accessKeyPattern.test(credentials.password))) {
      await credentialCodec(!!env.PORTAL_ENV).hash(env.PORTAL_ENV ? temporaryPassword() : credentials.password);
      await audit(db, "login_failed", null).run();
      throw new ApiError("INVALID_CREDENTIALS");
    }
    try {
      const response = await startSession(auth, db, expected, credentials.password, headers);
      // When the browser already has a session, retire its old token before returning the new cookie.
      if (sessionCookie.test(headers.get("cookie") ?? "")) await auth.api.signOut({ headers, asResponse: true });
      await audit(db, "login", expected.id).run();
      return response;
    } catch (error) {
      if (error instanceof ApiError && error.code === "INVALID_CREDENTIALS") await audit(db, "login_failed", null).run();
      throw error;
    }
  }

  const authAction = (method === "GET" && (path === "/api/auth/session" || path === "/api/me" || path === "/api/admin/accounts"))
    || (method === "POST" && (path === "/api/auth/logout" || path === "/api/auth/change-password" || (!!env.PORTAL_ENV && path === "/api/auth/access-key")));
  const action = accountAction.exec(path);
  const profileAction = matchProfileRoute(method, path);
  const sample = path === checksPath || path.startsWith(checksPath + "/");
  if (!results && !sample && !authAction && !profileAction && !submissionAction && !datasetAction && !(action && ((method === "POST" && action[2] === "reset-password") ||
    (method === "PATCH" && action[2] === "status")))) throw new ApiError("NOT_FOUND");

  const actor = await principal(auth, db, headers);
  if (path === "/api/auth/session") return json<AccountResponse>({ account: accountView(actor.account) }, actor.headers);
  if (path === "/api/auth/logout") {
    const signedOut = await auth.api.signOut({ headers, asResponse: true });
    if (!signedOut.ok) throw new ApiError("SERVICE_UNAVAILABLE");
    await audit(db, "logout", actor.account.id).run();
    return json({ ok: true }, signedOut.headers);
  }
  if (path === "/api/auth/change-password") return changePassword(request, auth, env, actor);
  if (path === "/api/auth/access-key") return json(issueAccessKey(env.AUTH_SECRET, [actor.account.id, actor.account.version]), actor.headers);

  requireReady(actor);
  if (results) return manageResults(request, env, actor);
  if (sample) return formatChecks(request, env, actor);
  if (datasetAction) return handleDatasetRoute(request, env, actor, datasetAction);
  if (submissionAction) return handleSubmissionRoute(request, env, actor, submissionAction);
  if (profileAction) return handleProfileRoute(request, env, actor, profileAction);
  if (path === "/api/me") return json<AccountResponse>({ account: accountView(actor.account) }, actor.headers);
  requireOrganizer(actor);
  if (!action) return json<AccountListResponse>({ accounts: await listAccounts(db) }, actor.headers);

  const target = await accountById(db, action[1]);
  if (!target) throw new ApiError("NOT_FOUND", actor.headers);
  if (target.id === actor.account.id) throw new ApiError("FORBIDDEN", actor.headers);
  if (action[2] === "reset-password") return resetPassword(env, actor, target);

  const { active } = await body(request, statusBody);
  const [updated] = await db.batch([
    db.prepare(`UPDATE portal_account SET active = ?, updated_at = ?
      WHERE user_id = ? AND credential_version = ? AND ${activeActor} RETURNING user_id`)
      .bind(Number(active), new Date().toISOString(), target.id, target.version, ...actorBindings(actor)),
    audit(db, active ? "account_activated" : "account_deactivated", actor.account.id, target.id, true),
  ]);
  if (updated.results.length !== 1) throw new ApiError("INVALID_INPUT", actor.headers);
  const current = await accountById(db, target.id);
  if (!current) throw new ApiError("NOT_FOUND", actor.headers);
  return json<AccountResponse>({ account: accountView(current) }, actor.headers);
}

const worker = {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    try { return await route(request, env); }
    catch (error) { return errorResponse(error); }
  },
};

export default worker;
