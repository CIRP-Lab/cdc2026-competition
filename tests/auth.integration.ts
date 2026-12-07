import assert from "node:assert/strict";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { chromium, expect } from "@playwright/test";
import { getPlatformProxy, unstable_dev, type Unstable_DevWorker } from "wrangler";
import type { AccountListResponse, AccountResponse, AuthErrorCode, AuthErrorResponse,
  TemporaryPasswordResponse } from "../src/services/auth/contracts";
import { provisionLocalAccounts } from "../backend/provision";
import type { TeamListResponse, TeamProfileInput, TeamProfileResponse } from "../src/services/profile/contracts";
import { syntheticPhotos } from "./profile-fixtures";
import type { ReceivedSubmission, SubmissionBatch, SubmissionHistory, SubmissionReceipt, TeamSubmissions } from "../src/services/submissions/contracts";
import type { CompetitionTask } from "../src/types/portal";

const execute = promisify(execFile);
const config = resolve("backend/wrangler.jsonc");
const newPassword = () => randomBytes(24).toString("base64url");
const unauthorized = "/api/admin/accounts";

async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((ready) => probe.listen(0, "127.0.0.1", ready));
  const address = probe.address();
  assert.ok(address && typeof address !== "string");
  await new Promise<void>((close) => probe.close(() => close()));
  return address.port;
}

interface Client { cookie?: string }

test("local Wrangler, D1, R2 and the Next portal support accounts, profiles and submissions", { timeout: 240_000 }, async (t) => {
  const state = await mkdtemp(join(tmpdir(), "cdc-auth-test-"));
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const secret = newPassword();
  const envFile = join(state, "worker.env");
  await writeFile(envFile, `AUTH_SECRET=${secret}\n`, { mode: 0o600 });
  let worker: Unstable_DevWorker | undefined;
  let frontend: ChildProcess | undefined;
  const sensitive = new Set<string>();
  t.after(async () => {
    if (frontend && frontend.exitCode === null) {
      const child = frontend;
      await new Promise<void>((done) => {
        child.once("exit", () => done());
        if (!child.kill()) done();
      });
    }
    await worker?.stop();
    await rm(state, { recursive: true, force: true });
  });

  const env = { ...process.env, WRANGLER_SEND_METRICS: "false", NEXT_TELEMETRY_DISABLED: "1" };
  async function dbAction<T>(action: (db: D1Database, photos: R2Bucket, submissions: R2Bucket) => Promise<T>) {
    const proxy = await getPlatformProxy<{ DB: D1Database; PHOTOS: R2Bucket; SUBMISSIONS: R2Bucket }>({
      configPath: config, envFiles: [envFile], persist: { path: join(state, "v3") }, remoteBindings: false,
    });
    try { return await action(proxy.env.DB, proxy.env.PHOTOS, proxy.env.SUBMISSIONS); }
    finally { await proxy.dispose(); }
  }
  async function restart(originValue = origin, local = "true") {
    if (worker) await worker.stop();
    worker = await unstable_dev("tests/fixtures/submission-worker.ts", {
      config, envFiles: [envFile], ip: "127.0.0.1", port: 0, local: true, persist: true, persistTo: state,
      vars: { AUTH_ORIGIN: originValue, AUTH_LOCAL: local, AUTH_SECRET: secret },
      logLevel: "none", inspect: false,
      experimental: { forceLocal: true, disableDevRegistry: true, disableExperimentalWarning: true, watch: false },
    });
  }

  const issued = new Map<string, string>();
  async function call<T>(path: string, options: {
    client?: Client; method?: "POST" | "PATCH" | "PUT" | "DELETE"; data?: unknown; origin?: string; status?: number;
    upload?: { bytes: Buffer | ReadableStream<Uint8Array>; type?: string };
    image?: { bytes: Buffer; type: string; extension?: string };
  } = {}) {
    assert.ok(worker);
    const headers = new Headers();
    if (options.method) headers.set("Origin", options.origin ?? origin);
    if (options.data !== undefined) headers.set("Content-Type", "application/json");
    if (options.upload) headers.set("Content-Type", options.upload.type ?? "application/json");
    if (options.image) {
      headers.set("Content-Type", options.image.type);
      if (options.image.extension) headers.set("X-Photo-Extension", options.image.extension);
    }
    if (options.client?.cookie) headers.set("Cookie", options.client.cookie);
    const uploadBody = Buffer.isBuffer(options.upload?.bytes) ? new Uint8Array(options.upload.bytes) : options.upload?.bytes;
    const response = await fetch(`http://127.0.0.1:${worker.port}${path}`, {
      headers, method: options.method ?? "GET",
      body: uploadBody ?? (options.image ? new Uint8Array(options.image.bytes) : options.data === undefined ? undefined : JSON.stringify(options.data)),
      ...(uploadBody instanceof ReadableStream ? { duplex: "half" } : {}),
      signal: AbortSignal.timeout(15_000),
    });
    const result = (response.headers.get("content-type")?.startsWith("image/") || response.headers.has("content-disposition")
      ? Buffer.from(await response.arrayBuffer()) : await response.json()) as T;
    const cookies = response.headers.getSetCookie();
    if (options.client) {
      for (const cookie of cookies) {
        if (/^(?:__Secure-)?cdc_auth\.session_token=/.test(cookie)) {
          options.client.cookie = cookie.split(";")[0];
          sensitive.add(options.client.cookie);
        }
      }
    }
    assert.equal(response.status, options.status ?? 200, `${options.method ?? "GET"} ${path}: ${(result as AuthErrorResponse)?.error?.code ?? "success"}`);
    assert.equal(response.headers.get("cache-control"), "no-store");
    return { result, cookies, headers: response.headers };
  }

  async function denied(path: string, code: AuthErrorCode, status: number, options: Parameters<typeof call>[1] = {}) {
    const { result } = await call<AuthErrorResponse>(path, { ...options, status });
    assert.equal(result.error.code, code);
  }
  const login = (identifier: string, password: string, client: Client, originValue?: string) =>
    call<AccountResponse>("/api/auth/login", { client, method: "POST", data: { identifier, password }, origin: originValue });
  const credential = (identifier: string) => {
    const value = issued.get(identifier);
    assert.ok(value, "Provisioned credential missing");
    return value;
  };
  async function change(client: Client, currentPassword: string, replacement: string) {
    sensitive.add(replacement);
    const result = await call<AccountResponse>("/api/auth/change-password",
      { client, method: "POST", data: { currentPassword, newPassword: replacement } });
    assert.equal(result.result.account.mustChangePassword, false);
  }

  await execute(process.execPath, [
    "node_modules/wrangler/bin/wrangler.js", "d1", "migrations", "apply", "DB",
    "--config", config, "--local", "--persist-to", state,
  ], { env, timeout: 30_000 });
  await dbAction(async (db) => {
    assert.equal(await provisionLocalAccounts(db, async (accounts) => {
      for (const account of accounts) {
        issued.set(account.identifier, account.temporaryPassword);
        sensitive.add(account.temporaryPassword);
      }
    }), 6);
    assert.equal(await provisionLocalAccounts(db, async () => assert.fail("Credentials should not be reissued")), 0);
    assert.equal(await db.prepare("SELECT count(*) FROM portal_account").first<number>("count(*)"), 6);
    const { results } = await db.prepare('SELECT password FROM "account"').all<{password: string}>();
    assert.ok(results.every(({ password }) => password.startsWith("scrypt-v1:") && !sensitive.has(password)));
  });

  await dbAction(async (db) => {
    await db.prepare("CREATE TABLE synthetic_storage_fault (id INTEGER PRIMARY KEY)").run();
  });
  await restart();
  await call("/api/health");
  await denied("/api/auth/session", "AUTHENTICATION_REQUIRED", 401);
  await denied("/api/auth/sign-up", "NOT_FOUND", 404, { method: "POST" });
  await denied("/api/auth/login", "FORBIDDEN", 403, { method: "POST", origin: "https://untrusted.example.test" });
  await denied("/api/auth/login", "INVALID_INPUT", 400, { method: "POST", data: { identifier: "demo-team-01", password: "x".repeat(6000) } });
  await denied("/api/auth/login", "INVALID_CREDENTIALS", 401,
    { method: "POST", data: { identifier: "demo-team-01", password: newPassword() } });
  await denied("/api/auth/login", "INVALID_CREDENTIALS", 401,
    { method: "POST", data: { identifier: "unknown-team", password: newPassword() } });

  const team: Client = {};
  const otherSession: Client = {};
  const started = performance.now();
  const first = await login(" DEMO-TEAM-01 ", credential("demo-team-01"), team);
  t.diagnostic(`Local Workerd HTTP sign-in wall time: ${Math.round(performance.now() - started)} ms`);
  assert.equal(first.result.account.mustChangePassword, true);
  assert.equal(first.result.account.team?.eligibility, "competition");
  assert.ok(first.cookies.some((cookie) => /HttpOnly/i.test(cookie) && /SameSite=Lax/i.test(cookie)
    && /Path=\//i.test(cookie) && !/;\s*Secure(?:;|$)/i.test(cookie) && !/;\s*Domain=/i.test(cookie)));
  assert.deepEqual(Object.keys(first.result), ["account"]);
  await login("demo-team-01", credential("demo-team-01"), otherSession);
  const prior = team.cookie;
  await denied("/api/me", "PASSWORD_CHANGE_REQUIRED", 403, { client: team });
  await denied("/api/team/profile", "PASSWORD_CHANGE_REQUIRED", 403, { client: team });
  await denied("/api/team/photo", "PASSWORD_CHANGE_REQUIRED", 403, { client: team });
  await denied(unauthorized, "PASSWORD_CHANGE_REQUIRED", 403, { client: team });
  await denied("/api/auth/change-password", "FORBIDDEN", 403,
    { method: "POST", client: team, origin: "https://untrusted.example.test" });
  const chosen = newPassword();
  const changeStarted = performance.now();
  await change(team, credential("demo-team-01"), chosen);
  t.diagnostic(`Local Workerd HTTP password-change wall time: ${Math.round(performance.now() - changeStarted)} ms`);
  assert.ok(prior && team.cookie && team.cookie !== prior, "Password change must rotate the cookie");
  await denied("/api/auth/session", "SESSION_EXPIRED", 401, { client: { cookie: prior } });
  await denied("/api/auth/session", "SESSION_EXPIRED", 401, { client: otherSession });
  await denied("/api/auth/login", "INVALID_CREDENTIALS", 401,
    { method: "POST", data: { identifier: "demo-team-01", password: credential("demo-team-01") } });
  assert.equal((await call<AccountResponse>("/api/me", { client: team })).result.account.id, first.result.account.id);
  await denied("/api/me?teamId=demo-team-02", "INVALID_INPUT", 400, { client: team });
  await denied(unauthorized, "FORBIDDEN", 403, { client: team });
  await denied(unauthorized + "/unknown/reset-password", "FORBIDDEN", 403, { client: team, method: "POST" });

  const photos = await syntheticPhotos();
  const getProfile = async (client: Client, path = "/api/team/profile") =>
    (await call<TeamProfileResponse>(path, { client })).result.profile;
  const putProfile = async (client: Client, data: TeamProfileInput) =>
    (await call<TeamProfileResponse>("/api/team/profile", { client, method: "PUT", data })).result.profile;
  const putPhoto = async (client: Client, bytes: Buffer, type: string, extension?: string) =>
    (await call<TeamProfileResponse>("/api/team/photo", { client, method: "PUT", image: { bytes, type, extension } })).result.profile;
  const initial = await getProfile(team);
  assert.equal(initial.onboardingComplete, false);
  const profileInput: TeamProfileInput = {
    revision: initial.revision, displayName: "Synthetic Harbor Team", biography: "",
    members: [{ name: "Synthetic Member A", affiliations: ["Fictional Coast Institute", "Fictional Pacific Institute"] }],
  };
  for (const invalid of [
    { ...profileInput, displayName: " " },
    { ...profileInput, members: [] },
    { ...profileInput, members: [{ name: "Synthetic Person", affiliations: [" "] }] },
  ]) await denied("/api/team/profile", "INVALID_INPUT", 400, { client: team, method: "PUT", data: invalid });
  const created = await putProfile(team, profileInput);
  assert.equal(created.onboardingComplete, true);
  assert.equal(created.biography, "");
  assert.equal(created.photo, null);
  assert.equal(created.members[0].affiliations.length, 2);
  assert.equal((await call<AccountResponse>("/api/me", { client: team })).result.account.identifier, "demo-team-01");

  const expanded = await putProfile(team, {
    revision: created.revision, displayName: created.displayName, biography: "Fictional team biography.",
    members: [{ ...created.members[0], name: "Synthetic Member B" }, { name: "Synthetic Member C", affiliations: ["Imaginary University"] }],
  });
  assert.equal(expanded.members[0].id, created.members[0].id);
  assert.equal(expanded.members.length, 2);
  const edited = await putProfile(team, {
    revision: expanded.revision, displayName: expanded.displayName, biography: expanded.biography, members: expanded.members.slice(0, 1),
  });
  assert.equal(edited.members.length, 1);
  await denied("/api/team/profile", "PROFILE_CONFLICT", 409, { client: team, method: "PUT", data: profileInput });
  await dbAction(async (db) => {
    await db.prepare(`CREATE TRIGGER test_member_insert_failure BEFORE INSERT ON team_member
      WHEN NEW.name = 'Synthetic Rejected Member'
      BEGIN SELECT RAISE(ABORT, 'synthetic member failure'); END`).run();
  });
  await denied("/api/team/profile", "SERVICE_UNAVAILABLE", 503, { client: team, method: "PUT", data: {
    revision: edited.revision, displayName: "Synthetic Rejected Title", biography: "Synthetic rejected bio",
    members: [{ name: "Synthetic Rejected Member", affiliations: ["Fictional Institution"] }],
  } });
  assert.deepEqual(await getProfile(team), edited);
  await dbAction((db) => db.prepare("DROP TRIGGER test_member_insert_failure").run());

  const denyPhoto = (bytes: Buffer, type: string, code: AuthErrorCode, status: number, extension?: string) =>
    denied("/api/team/photo", code, status, { client: team, method: "PUT", image: { bytes, type, extension } });
  await denyPhoto(Buffer.from("an invented non-image"), "image/png", "INVALID_PHOTO", 415);
  await denyPhoto(photos.png, "image/jpeg", "INVALID_PHOTO", 415);
  await denyPhoto(photos.jpeg, "image/jpeg", "INVALID_PHOTO", 415, "png");
  await denyPhoto(photos.png.subarray(0, 16), "image/png", "INVALID_PHOTO", 415);
  await denyPhoto(photos.tooWide, "image/png", "INVALID_PHOTO", 415);
  await denyPhoto(Buffer.alloc(5 * 1024 * 1024 + 1), "image/png", "PHOTO_TOO_LARGE", 413);
  await denied("/api/team/photo", "AUTHENTICATION_REQUIRED", 401);
  const firstPhoto = await putPhoto(team, photos.png, "image/png", "png");
  assert.equal(firstPhoto.photo?.mediaType, "image/png");
  assert.deepEqual(firstPhoto.members, edited.members);
  const original = await call<Buffer>("/api/team/photo", { client: team });
  assert.equal(original.headers.get("cross-origin-resource-policy"), "same-origin");

  await dbAction(async (db) => {
    await db.prepare(`CREATE TRIGGER test_photo_commit_failure BEFORE UPDATE ON team_photo
      BEGIN SELECT RAISE(ABORT, 'synthetic D1 replacement failure'); END`).run();
  });
  await denyPhoto(photos.jpeg, "image/jpeg", "SERVICE_UNAVAILABLE", 503);
  assert.ok((await call<Buffer>("/api/team/photo", { client: team })).result.equals(original.result));
  await dbAction(async (db, bucket) => {
    assert.equal((await bucket.list()).objects.length, 1, "Failed D1 update did not leave a second R2 object");
    await db.prepare("DROP TRIGGER test_photo_commit_failure").run();
  });

  const jpeg = await putPhoto(team, photos.jpeg, "image/jpeg", "jpeg");
  assert.equal(jpeg.photo?.mediaType, "image/jpeg");
  const rendered = await call<Buffer>("/api/team/photo", { client: team });
  assert.equal(rendered.headers.get("content-type"), "image/jpeg");
  assert.ok(!rendered.result.includes(photos.metadata));
  assert.equal(await dbAction(async (_, bucket) => (await bucket.list()).objects.length), 1);
  const removed = (await call<TeamProfileResponse>("/api/team/photo", { client: team, method: "DELETE" })).result.profile;
  assert.equal(removed.photo, null);
  await denied("/api/team/photo", "NOT_FOUND", 404, { client: team });
  await putPhoto(team, photos.png, "image/png");
  await call("/api/auth/logout", { client: team, method: "POST" });
  await login("demo-team-01", chosen, team);
  assert.equal((await getProfile(team)).displayName, edited.displayName);

  await restart();
  assert.equal((await call<AccountResponse>("/api/me", { client: team })).result.account.id, first.result.account.id);
  const organizer: Client = {};
  await login("demo-organizer", credential("demo-organizer"), organizer);
  await denied(unauthorized, "PASSWORD_CHANGE_REQUIRED", 403, { client: organizer });
  const organizerPassword = newPassword();
  await change(organizer, credential("demo-organizer"), organizerPassword);
  const adminTeams = (await call<TeamListResponse>("/api/admin/teams", { client: organizer })).result.teams;
  assert.equal(adminTeams.filter(({ eligibility }) => eligibility === "competition").length, 4);
  const inspection = await getProfile(organizer, `/api/admin/teams/${edited.id}`);
  assert.equal(inspection.displayName, edited.displayName);
  assert.ok((await call<Buffer>(`/api/admin/teams/${edited.id}/photo`, { client: organizer })).result.equals(original.result));
  await denied(`/api/admin/teams/${edited.id}/photo`, "FORBIDDEN", 403, { client: team });
  await denied(`/api/admin/teams/${edited.id}`, "FORBIDDEN", 403, { client: team });
  await denied("/api/team/profile?teamId=other", "INVALID_INPUT", 400, { client: team });
  const directory = (await call<AccountListResponse>(unauthorized, { client: organizer })).result.accounts;
  assert.equal(directory.length, 6);
  assert.equal(directory.filter(({ team }) => team?.eligibility === "test").length, 1);
  assert.ok(directory.every((account) => !("password" in account) && !("token" in account) && !("email" in account)));
  const target = first.result.account.id;
  const reset = await call<TemporaryPasswordResponse>(`${unauthorized}/${target}/reset-password`, { client: organizer, method: "POST" });
  sensitive.add(reset.result.temporaryPassword);
  await denied("/api/me", "SESSION_EXPIRED", 401, { client: team });
  await denied("/api/auth/login", "INVALID_CREDENTIALS", 401, { method: "POST", data: { identifier: "demo-team-01", password: chosen } });
  assert.equal((await login("demo-team-01", reset.result.temporaryPassword, team)).result.account.mustChangePassword, true);
  assert.equal((await call<AccountResponse>(`${unauthorized}/${target}/status`,
    { client: organizer, method: "PATCH", data: { active: false } })).result.account.active, false);
  await denied("/api/auth/session", "SESSION_EXPIRED", 401, { client: team });
  await denied("/api/auth/login", "INVALID_CREDENTIALS", 401,
    { method: "POST", data: { identifier: "demo-team-01", password: reset.result.temporaryPassword } });
  await call(`${unauthorized}/${target}/status`, { client: organizer, method: "PATCH", data: { active: true } });

  const testTeam: Client = {};
  assert.equal((await login("demo-test", credential("demo-test"), testTeam)).result.account.team?.eligibility, "test");
  const logoutCookie = testTeam.cookie;
  await call("/api/auth/logout", { client: testTeam, method: "POST" });
  await denied("/api/auth/session", "SESSION_EXPIRED", 401, { client: { cookie: logoutCookie } });
  const testAccount = directory.find(({ team }) => team?.eligibility === "test");
  assert.ok(testAccount);
  const testReset = await call<TemporaryPasswordResponse>(`${unauthorized}/${testAccount.id}/reset-password`, { client: organizer, method: "POST" });
  sensitive.add(testReset.result.temporaryPassword);
  const testLogin = await login("demo-test", testReset.result.temporaryPassword, testTeam);
  assert.equal(testLogin.result.account.team?.eligibility, "test");
  assert.equal(testLogin.result.account.mustChangePassword, true);
  assert.equal((await call<AccountResponse>("/api/me", { client: organizer })).result.account.role, "organizer");

  const testPassword = newPassword();
  await change(testTeam, testReset.result.temporaryPassword, testPassword);
  const isolated = await getProfile(testTeam);
  await denied(`/api/admin/teams/${edited.id}`, "FORBIDDEN", 403, { client: testTeam });
  await denied(`/api/admin/teams/${edited.id}/photo`, "FORBIDDEN", 403, { client: testTeam });
  await denied("/api/team/profile", "INVALID_INPUT", 400, { client: testTeam, method: "PUT",
    data: { revision: isolated.revision, displayName: "Synthetic Test Team", biography: "", members: edited.members } });
  await putProfile(testTeam, { revision: isolated.revision, displayName: "Synthetic Test Team",
    biography: "Synthetic biography", members: [{ name: "Synthetic Tester", affiliations: ["Synthetic Institution"] }] });
  await putPhoto(testTeam, photos.png, "image/png");
  await denied("/api/admin/test-account/reset", "FORBIDDEN", 403, { client: testTeam, method: "POST" });
  const api = "/api/submissions";
  const adminSubmissions = "/api/admin/submissions";
  const pathTo = (batch: SubmissionBatch) => `${api}/${batch.id}`;
  const filePath = (batch: SubmissionBatch, index: number) => `${pathTo(batch)}/files/${batch.files[index].id}`;
  const describeFile = (filename: string, bytes: Buffer) => ({ filename, byteLength: bytes.length, mediaType: "application/json" });
  const sample = Buffer.from(JSON.stringify({ synthetic: true, samples: [1, 2, 3] }));
  const nextSample = Buffer.from(JSON.stringify({ synthetic: true, samples: [4, 5, 6] }));
  const draftFor = async (client: Client, task: CompetitionTask, files: ReturnType<typeof describeFile>[]) =>
    (await call<{ batch: SubmissionBatch }>(api, { client, method: "POST", data: { task, files }, status: 201 })).result.batch;
  const uploadOptions = (client: Client, bytes: Buffer | ReadableStream<Uint8Array>, type = "application/json") =>
    ({ client, method: "PUT" as const, upload: { bytes, type } });
  const transfer = async (client: Client, batch: SubmissionBatch, index: number, bytes = sample) =>
    (await call<{ batch: SubmissionBatch }>(filePath(batch, index), uploadOptions(client, bytes))).result.batch;
  const finalize = async (client: Client, batch: SubmissionBatch) =>
    (await call<{ submission: ReceivedSubmission }>(`${pathTo(batch)}/finalize`, { client, method: "POST" })).result.submission;
  const list = async (client: Client) => (await call<TeamSubmissions>(api, { client })).result;
  const objects = () => dbAction(async (_db, _photos, bucket) => (await bucket.list()).objects.map(({ key }) => key).sort());
  let competitionObjects: string[] = [];
  let resetSubmission: SubmissionBatch | undefined;

  await t.test("private submission API, collection failures, quotas, and persistence", async () => {
    // The earlier authentication cases deliberately exhausted this fixture's identifier throttle.
    await dbAction(async (db) => {
      await db.prepare("DELETE FROM login_attempt WHERE bucket = ?").bind(createHash("sha256").update("demo-team-01").digest("hex")).run();
    });
    await login("demo-team-01", reset.result.temporaryPassword, team);
    const competitionPassword = newPassword();
    await change(team, reset.result.temporaryPassword, competitionPassword);
    await denied(api, "AUTHENTICATION_REQUIRED", 401);
    await denied(api, "FORBIDDEN", 403, { client: organizer });
    await denied(adminSubmissions, "FORBIDDEN", 403, { client: team });
    await denied(api, "FORBIDDEN", 403, { client: team, method: "POST", origin: "https://untrusted.example.test" });
    await denied(`${api}?teamId=other`, "INVALID_INPUT", 400, { client: team });
    const badManifest = (files: unknown[], task: CompetitionTask = "detection") =>
      ({ client: team, method: "POST" as const, data: { task, files } });
    await denied(api, "INVALID_INPUT", 400, badManifest([describeFile("../not-allowed.json", sample)]));
    await denied(api, "INVALID_INPUT", 400, badManifest([describeFile("empty.json", Buffer.alloc(0))]));
    await denied(api, "UNSUPPORTED_SUBMISSION_FILE", 415, badManifest([describeFile("synthetic.zip", sample)]));
    await denied(api, "SUBMISSION_TOO_LARGE", 413, badManifest([{ ...describeFile("large.json", sample), byteLength: 4_194_305 }]));
    await denied(api, "SUBMISSION_CONFLICT", 409, badManifest([describeFile("same.json", sample), describeFile("SAME.JSON", sample)]));
    await denied(api, "SUBMISSION_LIMIT", 409, badManifest([describeFile("one.json", sample), describeFile("two.json", sample)], "prediction"));
    await denied(api, "SUBMISSION_LIMIT", 409, badManifest(Array.from({ length: 5 }, (_, i) =>
      ({ ...describeFile(`batch-${i}.json`, sample), byteLength: 4_194_304 }))));

    const detection = await draftFor(team, "detection", [describeFile("detection-a.json", sample), describeFile("detection-b.json", nextSample)]);
    assert.equal(detection.status, "draft");
    assert.deepEqual(detection.files.map((file) => file.status), ["pending", "pending"]);
    assert.equal((await list(team)).drafts[0].id, detection.id);
    await denied(api, "SUBMISSION_CONFLICT", 409, badManifest([describeFile("different.json", sample)]));
    await denied(pathTo(detection), "NOT_FOUND", 404, { client: testTeam });
    await denied(filePath(detection, 0), "NOT_FOUND", 404, uploadOptions(testTeam, sample));
    await denied(`${pathTo(detection)}/finalize`, "SUBMISSION_INCOMPLETE", 409, { client: team, method: "POST" });
    await denied(`${pathTo(detection)}/receipt`, "NOT_FOUND", 404, { client: team });

    await denied(filePath(detection, 0), "UNSUPPORTED_SUBMISSION_FILE", 415, uploadOptions(team, sample, "text/plain"));
    await denied(filePath(detection, 0), "SUBMISSION_TOO_LARGE", 413, uploadOptions(team, Buffer.concat([sample, Buffer.from(" ")])));
    await denied(filePath(detection, 1), "INVALID_SUBMISSION_JSON", 422, uploadOptions(team, Buffer.alloc(nextSample.length, 0x2a)));
    const oversizedStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(sample));
        controller.enqueue(new Uint8Array([0x20]));
        controller.close();
      },
    });
    await denied(filePath(detection, 0), "SUBMISSION_TOO_LARGE", 413, uploadOptions(team, oversizedStream));
    await dbAction(async (db) => { await db.prepare("INSERT INTO synthetic_storage_fault VALUES (1)").run(); });
    await denied(filePath(detection, 0), "SUBMISSION_UNAVAILABLE", 503, uploadOptions(team, sample));
    assert.deepEqual(await objects(), []);
    assert.equal((await list(team)).drafts[0].files[0].status, "pending");
    const partiallyUploaded = await transfer(team, detection, 0);
    assert.equal(partiallyUploaded.files[0].sha256, createHash("sha256").update(sample).digest("hex"));
    const firstObject = (await objects())[0];

    // Cause the D1 commit to fail after a real R2 PUT. The existing successful file must be preserved.
    await dbAction(async (db) => {
      await db.exec("CREATE TRIGGER fail_synthetic_file BEFORE UPDATE OF attempt_id ON submission_file WHEN NEW.attempt_id IS NOT NULL BEGIN SELECT RAISE(ABORT, 'synthetic D1 failure'); END;");
    });
    await denied(filePath(detection, 1), "SUBMISSION_UNAVAILABLE", 503, uploadOptions(team, nextSample));
    assert.deepEqual(await objects(), [firstObject]);
    await denied(`${pathTo(detection)}/finalize`, "SUBMISSION_INCOMPLETE", 409, { client: team, method: "POST" });
    await dbAction(async (db) => { await db.prepare("DROP TRIGGER fail_synthetic_file").run(); });
    const uploaded = await transfer(team, detection, 1, nextSample);
    assert.equal(uploaded.status, "ready");
    const extra = (await call<{ batch: SubmissionBatch }>(`${pathTo(detection)}/files`,
      { client: team, method: "POST", data: { files: [describeFile("remove-me.json", sample)] } })).result.batch;
    await transfer(team, extra, 2);
    await call(filePath(extra, 2), { client: team, method: "DELETE" });
    assert.equal((await objects()).length, 2);

    await dbAction(async (db) => {
      await db.exec("CREATE TRIGGER fail_synthetic_finalize BEFORE UPDATE OF status ON submission_batch WHEN NEW.status = 'received' BEGIN SELECT RAISE(ABORT, 'synthetic D1 failure'); END;");
    });
    await denied(`${pathTo(detection)}/finalize`, "SUBMISSION_UNAVAILABLE", 503, { client: team, method: "POST" });
    await denied(`${pathTo(detection)}/receipt`, "NOT_FOUND", 404, { client: team });
    await dbAction(async (db) => { await db.prepare("DROP TRIGGER fail_synthetic_finalize").run(); });

    const [received, duplicate] = await Promise.all([finalize(team, detection), finalize(team, detection)]);
    assert.deepEqual(received, duplicate);
    assert.equal(received.receipt.fileCount, 2);
    assert.equal(received.receipt.totalBytes, sample.length + nextSample.length);
    assert.equal(received.receipt.teamName, edited.displayName);
    assert.equal(received.receipt.eligibility, "competition");
    assert.equal(received.validationStatus, "pending");
    assert.equal(received.evaluationStatus, "not_evaluated");
    assert.equal(received.receipt.status, "received");
    assert.ok(received.receipt.finalizedAt.endsWith("Z"));
    await transfer(team, detection, 0, nextSample);
    await denied(filePath(detection, 0), "SUBMISSION_CONFLICT", 409, { client: team, method: "DELETE" });
    await denied(`${pathTo(detection)}/receipt`, "NOT_FOUND", 404, { client: testTeam });
    await denied(filePath(detection, 0), "NOT_FOUND", 404, { client: testTeam });
    await denied(filePath(detection, 0), "AUTHENTICATION_REQUIRED", 401);
    await denied(`/api/${firstObject}`, "NOT_FOUND", 404, { client: team });
    const receivedDownload = await call<Buffer>(`${adminSubmissions}/${detection.id}/files/${detection.files[0].id}`, { client: organizer });
    assert.deepEqual(receivedDownload.result, sample);
    assert.match(receivedDownload.headers.get("content-disposition") ?? "", /attachment.*detection-a\.json/);
    assert.equal(receivedDownload.headers.get("x-content-type-options"), "nosniff");

    await dbAction(async (db) => {
      await db.prepare("UPDATE submission_settings SET max_team_bytes = max_batch_bytes WHERE id = 1").run();
      await db.prepare("UPDATE submission_settings SET allow_resubmissions = 0 WHERE id = 1").run();
    });
    await denied(api, "SUBMISSION_CONFLICT", 409, badManifest([describeFile("second-detection.json", sample)]));
    await denied(api, "SUBMISSION_LIMIT", 409, badManifest(Array.from({ length: 4 }, (_, i) =>
      ({ ...describeFile(`quota-${i}.json`, sample), byteLength: 4_194_304 })), "tracking"));
    await dbAction(async (db) => {
      await db.prepare("UPDATE submission_settings SET max_team_bytes = 67108864, allow_resubmissions = 1, parallel_uploads = 1 WHERE id = 1").run();
    });

    const large = Buffer.from(JSON.stringify({ synthetic: "x".repeat(275_000) }));
    const tracking = await draftFor(team, "tracking", [describeFile("tracking-a.json", large), describeFile("tracking-b.json", sample)]);
    function pausedUpload(bytes: Buffer) {
      let controller: ReadableStreamDefaultController<Uint8Array>;
      const body = new ReadableStream<Uint8Array>({ start(next) { controller = next; next.enqueue(new Uint8Array(bytes.subarray(0, 1))); } });
      return { body, finish() { controller.enqueue(new Uint8Array(bytes.subarray(1))); controller.close(); } };
    }
    async function waitForLease(fileId: string) {
      await dbAction(async (db) => {
        for (let i = 0; i < 100; i++) {
          if (await db.prepare("SELECT 1 FROM submission_attempt WHERE file_id = ? AND status = 'writing'").bind(fileId).first()) return;
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
        assert.fail("Upload did not reserve its transfer slot");
      });
    }
    const paused = pausedUpload(large);
    const trackingUpload = call<{ batch: SubmissionBatch }>(filePath(tracking, 0), uploadOptions(team, paused.body));
    void trackingUpload.catch(() => {});
    try {
      await waitForLease(tracking.files[0].id);
      await denied(filePath(tracking, 0), "UPLOAD_BUSY", 409, uploadOptions(team, large));
      await denied(filePath(tracking, 1), "UPLOAD_BUSY", 409, uploadOptions(team, sample));
    } finally { paused.finish(); }
    const streamed = (await trackingUpload).result.batch.files[0];
    assert.equal(streamed.transportStatus, "syntax_pending");
    assert.equal(streamed.sha256, createHash("sha256").update(large).digest("hex"));
    await transfer(team, tracking, 1);
    await finalize(team, tracking);

    const prediction = await draftFor(team, "prediction", [describeFile("prediction.json", sample)]);
    const closing = pausedUpload(sample);
    const crossing = call(filePath(prediction, 0), uploadOptions(team, closing.body));
    void crossing.catch(() => {});
    try {
      await waitForLease(prediction.files[0].id);
      await dbAction(async (db) => {
        await db.prepare("UPDATE submission_settings SET closes_at = ? WHERE id = 1").bind(new Date(0).toISOString()).run();
      });
    } finally { closing.finish(); }
    await crossing;
    await denied(`${pathTo(prediction)}/finalize`, "SUBMISSIONS_CLOSED", 409, { client: team, method: "POST" });
    await denied(api, "SUBMISSIONS_CLOSED", 409, badManifest([describeFile("closed.json", sample)]));
    await dbAction(async (db) => {
      await db.prepare("UPDATE submission_settings SET closes_at = NULL, parallel_uploads = 2 WHERE id = 1").run();
    });
    const predictionReceipt = (await finalize(team, prediction)).receipt;
    assert.equal(predictionReceipt.fileCount, 1);
    const secondPrediction = await draftFor(team, "prediction", [describeFile("prediction-second.json", sample)]);
    await transfer(team, secondPrediction, 0);
    assert.notEqual((await finalize(team, secondPrediction)).receipt.id, predictionReceipt.id);
    assert.equal((await finalize(team, prediction)).receipt.id, predictionReceipt.id);

    const expired = await draftFor(team, "detection", [describeFile("expired.json", sample)]);
    await transfer(team, expired, 0);
    const beforeCleanup = (await objects()).length;
    await dbAction(async (db) => {
      await db.prepare("UPDATE submission_batch SET expires_at = ? WHERE id = ?").bind(new Date(0).toISOString(), expired.id).run();
    });
    assert.equal((await list(team)).drafts.length, 0);
    const abandon = await draftFor(team, "detection", [describeFile("discarded.json", sample)]);
    assert.equal((await objects()).length, beforeCleanup - 1);
    await transfer(team, abandon, 0);
    await call(pathTo(abandon), { client: team, method: "DELETE" });
    assert.equal((await objects()).length, beforeCleanup - 1);
    competitionObjects = await objects();

    const testDraft = await draftFor(testTeam, "detection", [describeFile("test-team.json", sample)]);
    const expiring = pausedUpload(sample);
    const revoked = denied(filePath(testDraft, 0), "SESSION_EXPIRED", 401, uploadOptions(testTeam, expiring.body));
    void revoked.catch(() => {});
    try {
      await waitForLease(testDraft.files[0].id);
      await dbAction(async (db) => {
        await db.prepare('UPDATE "session" SET expiresAt = ? WHERE userId = ?')
          .bind(new Date(0).toISOString(), testAccount.id).run();
      });
    } finally { expiring.finish(); }
    await revoked;
    assert.deepEqual(await objects(), competitionObjects);
    await login("demo-test", testPassword, testTeam);
    assert.equal((await list(testTeam)).drafts[0].files[0].status, "pending");
    await transfer(testTeam, testDraft, 0);
    assert.equal((await finalize(testTeam, testDraft)).receipt.eligibility, "test");
    resetSubmission = testDraft;

    await restart();
    const history = await list(team);
    assert.equal(history.submissions.length, 4);
    assert.ok(history.submissions.some(({ receipt }) => receipt.id === received.receipt.id));
    const persisted = await call<{ receipt: SubmissionReceipt }>(`${pathTo(detection)}/receipt`, { client: team });
    assert.deepEqual(persisted.result.receipt, received.receipt);
    assert.deepEqual((await call<Buffer>(filePath(detection, 0), { client: team })).result, sample);
    assert.deepEqual((await call<Buffer>(filePath(tracking, 0), { client: team })).result, large);
    assert.equal((await call<SubmissionHistory>(adminSubmissions, { client: organizer })).result.submissions.length, 4);
    assert.equal((await call<SubmissionHistory>(`${adminSubmissions}?eligibility=test`, { client: organizer })).result.submissions.length, 1);
  });

  const resetProfile = (await call<TeamProfileResponse>("/api/admin/test-account/reset",
    { client: organizer, method: "POST" })).result.profile;
  assert.equal(resetProfile.onboardingComplete, false);
  assert.equal(resetProfile.eligibility, "test");
  assert.equal(resetProfile.photo, null);
  assert.equal(resetProfile.biography, "");
  assert.deepEqual(resetProfile.members, []);
  assert.equal((await getProfile(organizer, `/api/admin/teams/${edited.id}`)).revision, edited.revision);
  assert.ok((await call<Buffer>(`/api/admin/teams/${edited.id}/photo`, { client: organizer })).result.equals(original.result));
  assert.equal(await dbAction(async (_, bucket) => (await bucket.list()).objects.length), 1);

  assert.ok(resetSubmission);
  await denied(`${pathTo(resetSubmission)}/receipt`, "NOT_FOUND", 404, { client: testTeam });
  await denied(filePath(resetSubmission, 0), "NOT_FOUND", 404, { client: testTeam });
  assert.deepEqual((await list(testTeam)).submissions, []);
  assert.deepEqual(await objects(), competitionObjects);

  const idle: Client = {};
  const absolute: Client = {};
  const idleId = (await login("demo-team-02", credential("demo-team-02"), idle)).result.account.id;
  const absoluteId = (await login("demo-team-03", credential("demo-team-03"), absolute)).result.account.id;
  await dbAction(async (db) => {
    await db.batch([
      db.prepare('UPDATE "session" SET expiresAt = ? WHERE userId = ?').bind(new Date(0).toISOString(), idleId),
      db.prepare('UPDATE "session" SET createdAt = ? WHERE userId = ?').bind(new Date(0).toISOString(), absoluteId),
    ]);
  });
  await restart();
  await denied("/api/auth/session", "SESSION_EXPIRED", 401, { client: idle });
  await denied("/api/auth/session", "SESSION_EXPIRED", 401, { client: absolute });

  for (let i = 0; i < 8; i++) {
    await denied("/api/auth/login", "INVALID_CREDENTIALS", 401,
      { method: "POST", data: { identifier: "rate-limit-test", password: newPassword() } });
  }
  await denied("/api/auth/login", "RATE_LIMITED", 429,
    { method: "POST", data: { identifier: "rate-limit-test", password: newPassword() } });

  await t.test("browser onboarding, private photos, submission retry, receipts, organizer download, and session expiry", async () => {
    assert.ok(worker);
    frontend = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", String(port)], {
      env: { ...env, CDC_APP_MODE: "backend", CDC_AUTH_WORKER_PORT: String(worker.port), CDC_BASE_PATH: "" },
      stdio: "ignore",
    });
    for (let i = 0; ; i++) {
      const health = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(2000) }).catch(() => null);
      if (health?.ok) break;
      assert.ok(i < 80 && frontend.exitCode === null, "The Next authentication proxy did not start");
      await new Promise((ready) => setTimeout(ready, 250));
    }
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      await page.goto(`${origin}/dashboard`);
      await expect(page).toHaveURL(`${origin}/login`);
      await page.getByLabel("Account identifier").fill("demo-team-04");
      await page.getByLabel("Password", { exact: true }).fill(credential("demo-team-04"));
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page).toHaveURL(`${origin}/account`);
      await expect(page.getByText("Change your temporary password to access the portal.")).toBeVisible();
      const replacement = newPassword();
      sensitive.add(replacement);
      await page.getByLabel("Current password").fill(credential("demo-team-04"));
      await page.getByLabel("New password", { exact: true }).fill(replacement);
      await page.getByLabel("Confirm new password").fill(replacement);
      await page.getByRole("button", { name: "Change password" }).click();
      await expect(page.getByRole("heading", { name: "Team onboarding" })).toBeVisible();
      await page.setViewportSize({ width: 390, height: 844 });
      for (const appearance of ["light", "dark", "system"]) {
        const selector = page.getByLabel("Appearance");
        await selector.selectOption(appearance);
        await expect(selector).toHaveValue(appearance);
        await expect(page.getByLabel("Team name", { exact: true })).toBeVisible();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      }
      await page.getByLabel("Team name", { exact: true }).fill("Synthetic Browser Team");
      await page.getByLabel("Member 1 name").fill("Synthetic Browser Member");
      await page.getByLabel("Member 1 affiliation 1").fill("Fictional Ocean Institute");
      await page.getByLabel(/Team photograph/).setInputFiles({ name: "synthetic-invalid.png", mimeType: "image/png", buffer: Buffer.from("synthetic invalid photo") });
      await page.getByRole("button", { name: "Save team profile" }).click();
      await expect(page.getByText(/Team details were saved. Photo change failed/)).toBeVisible();
      await page.getByRole("button", { name: "Cancel photo change" }).click();
      await page.getByRole("link", { name: "Continue to dashboard" }).click();
      await expect(page).toHaveURL(`${origin}/dashboard`);
      await page.reload();
      await expect(page.getByRole("heading", { name: "Team dashboard" })).toBeVisible();
      assert.deepEqual(await page.evaluate(() => ({ local: Object.keys(localStorage), session: Object.keys(sessionStorage) })),
        { local: ["cdc2026-appearance"], session: [] });
      await expect(page.getByRole("link", { name: "Upload files or review receipts" })).toBeVisible();
      await page.getByRole("link", { name: "Upload files or review receipts" }).click();
      await expect(page).toHaveURL(`${origin}/submit`);
      await page.getByRole("checkbox", { name: /independently invented synthetic data/ }).check();
      const detectionSection = page.getByRole("region", { name: "Fish detection" });
      let attempts = 0;
      await page.route("**/api/submissions/*/files/*", async (route) => {
        if (route.request().method() === "PUT" && ++attempts === 2) {
          await route.fulfill({ status: 503, json: { error: { code: "SUBMISSION_UNAVAILABLE", message: "Synthetic interrupted transfer." } } });
        } else await route.continue();
      });
      await detectionSection.getByLabel(/Choose files for Fish detection/i).setInputFiles([
        { name: "browser-a.json", mimeType: "application/json", buffer: sample },
        { name: "browser-b.json", mimeType: "application/json", buffer: nextSample },
      ]);
      await expect(detectionSection.getByText(/2 selected/)).toBeVisible();
      await detectionSection.getByRole("button", { name: "Upload selected files" }).click();
      await expect(detectionSection.getByText(/Transfer failed/)).toBeVisible();
      await expect(detectionSection.getByRole("button", { name: "Finalize batch" })).toBeDisabled();
      await detectionSection.getByRole("button", { name: "Retry browser-b.json" }).click();
      await expect(detectionSection.getByText(/2 uploaded/)).toBeVisible();
      assert.equal(attempts, 3, "Retry should transfer only the failed file");
      await expect(page.getByText("No finalized submissions yet.")).toBeVisible();
      await detectionSection.getByRole("button", { name: "Finalize batch" }).click();
      await expect(page.getByText(/Batch received. Receipt/)).toBeVisible();
      await page.reload();
      const receiptList = page.getByRole("region", { name: "Submission history" });
      await expect(receiptList.getByText(/Synthetic Browser Team.*HST/)).toBeVisible();
      await expect(receiptList.getByText("Validation pending")).toBeVisible();
      await expect(receiptList.getByText("Evaluation not started")).toBeVisible();
      await receiptList.getByRole("button", { name: "Copy receipt ID" }).click();
      await expect(receiptList.getByRole("status")).toContainText(/Receipt ID copied|Select the receipt ID/);
      await receiptList.getByRole("button", { name: "Show files" }).click();
      await expect(receiptList.getByRole("link", { name: "browser-a.json" })).toBeVisible();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));

      await page.goto(`${origin}/admin/accounts`);
      await expect(page.getByText("Organizer access is required.")).toBeVisible();
      await page.getByRole("link", { name: "Account settings" }).click();
      await expect(page.getByLabel("Team name", { exact: true })).toHaveValue("Synthetic Browser Team");
      await page.getByLabel(/Team photograph/).setInputFiles({ name: "synthetic.png", mimeType: "image/png", buffer: photos.png });
      await expect(page.getByText("Photo selected.")).toBeVisible();
      await page.getByRole("button", { name: "Save team profile" }).click();
      await expect(page.getByText("Team profile saved.")).toBeVisible();
      await page.reload();
      await expect(page.getByRole("img", { name: "Team photograph preview" })).toHaveJSProperty("naturalWidth", 16);
      await page.getByLabel("Team name", { exact: true }).fill("An unsaved synthetic edit");
      await dbAction(async (db) => {
        await db.prepare('UPDATE "session" SET expiresAt = ? WHERE userId = (SELECT user_id FROM portal_account WHERE login_identifier = ?)')
          .bind(new Date(0).toISOString(), "demo-team-04").run();
      });
      await page.getByRole("button", { name: "Save team profile" }).click();
      await expect(page).toHaveURL(`${origin}/login`);
      await expect(page.getByText(/session expired or was revoked/)).toBeVisible();
      await page.getByLabel("Account identifier").fill("demo-team-04");
      await page.getByLabel("Password", { exact: true }).fill(replacement);
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page).toHaveURL(`${origin}/dashboard`);
      await page.getByRole("link", { name: "Account settings" }).click();
      await expect(page.getByLabel("Team name", { exact: true })).toHaveValue("Synthetic Browser Team");
      await page.getByRole("button", { name: "Sign out" }).click();
      await expect(page).toHaveURL(`${origin}/login`);

      await page.getByLabel("Account identifier").fill("demo-organizer");
      await page.getByLabel("Password", { exact: true }).fill(organizerPassword);
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page).toHaveURL(`${origin}/admin`);
      await page.getByRole("link", { name: "Account management" }).click();
      await expect(page).toHaveURL(`${origin}/admin/accounts`);
      const photoRow = page.getByRole("row").filter({ hasText: "Synthetic Browser Team" });
      await photoRow.getByRole("button", { name: "View profile" }).click();
      await expect(page.getByRole("dialog").getByText("Fictional Ocean Institute")).toBeVisible();
      await expect(page.getByRole("dialog").getByRole("img", { name: "Private team photograph" })).toHaveJSProperty("naturalWidth", 16);
      await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
      await page.getByRole("button", { name: "Reset test profile" }).click();
      await expect(page.getByRole("dialog").getByRole("heading", { name: "Reset the test team profile?" })).toBeVisible();
      await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
      await expect(page.getByText("The noncompetitive test profile and submissions were reset.")).toBeVisible();
      await page.getByRole("link", { name: "Submissions", exact: true }).click();
      await expect(page).toHaveURL(`${origin}/admin/submissions`);
      const receivedBatch = page.getByRole("listitem").filter({ hasText: "Synthetic Browser Team" });
      await receivedBatch.getByRole("button", { name: "Show files" }).click();
      const download = page.waitForEvent("download");
      await receivedBatch.getByRole("link", { name: "browser-b.json" }).click();
      assert.equal((await download).suggestedFilename(), "browser-b.json");
      await page.getByLabel("Team eligibility").selectOption("test");
      await expect(page.getByText("No finalized submissions yet.")).toBeVisible();
      await page.getByRole("link", { name: "Account management" }).click();
      const row = page.getByRole("row").filter({ hasText: "Demo Team 03" });
      await row.getByRole("button", { name: "Reset password" }).click();
      const confirmation = page.getByRole("dialog");
      await confirmation.getByRole("button", { name: "Confirm" }).click();
      await expect(confirmation.getByRole("heading", { name: "Temporary password" })).toBeVisible();
      await confirmation.getByRole("button", { name: "Done" }).click();
      await expect(confirmation).toBeHidden();
      await worker?.stop();
      worker = undefined;
      await page.reload();
      await expect(page.getByText(/local authentication service is unavailable/i)).toBeVisible();
      await expect(page.getByRole("button", { name: /Demo Team/ })).toHaveCount(0);
    } catch (error) {
      let message = error instanceof Error ? error.message : "Browser authentication check failed";
      for (const value of sensitive) message = message.replaceAll(value, "[redacted]");
      throw new Error(message);
    } finally {
      await browser.close();
    }
  });

  const secureOrigin = "https://portal.example.test";
  await restart(secureOrigin, "false");
  const tlsClient: Client = {};
  const secure = await login("demo-test", testPassword, tlsClient, secureOrigin);
  await denied("/api/team/photo", "FORBIDDEN", 403, { client: tlsClient, method: "PUT", origin: secureOrigin,
    image: { bytes: photos.png, type: "image/png" } });
  assert.ok(secure.cookies.some((cookie) => cookie.startsWith("__Secure-cdc_auth.session_token=")
    && /;\s*Secure(?:;|$)/i.test(cookie) && /HttpOnly/i.test(cookie) && /SameSite=Lax/i.test(cookie)
    && /Path=\//i.test(cookie) && !/;\s*Domain=/i.test(cookie)));
});
