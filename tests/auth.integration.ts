import assert from "node:assert/strict";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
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
import { organizerRecoveryPlan, provisioningInventory } from "../backend/hosted-provisioning";
import { credentialCodec } from "../backend/credentials";
import { provisionLocalAccounts } from "../backend/provision";
import type { TeamListResponse, TeamProfileInput, TeamProfileResponse, TestAccountResetResponse } from "../src/services/profile/contracts";
import { syntheticArchive } from "./submission-fixtures";
import { syntheticPhotos } from "./profile-fixtures";
import type { ReceivedSubmission, SubmissionBatch, SubmissionReceipt, TeamSubmissions } from "../src/services/submissions/contracts";
import type { CompetitionSettings, ExportManifest, OrganizerOverview, OrganizerSubmissionList, PreparedExport } from "../src/services/submissions/organizer-contracts";
import { exportToDirectory } from "../scripts/organizer-export";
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
  async function restart(originValue = origin, local = "true", portalEnv?: "staging" | "production", access = "disabled") {
    if (worker) await worker.stop();
    worker = await unstable_dev("tests/fixtures/submission-worker.ts", {
      config, envFiles: [envFile], ip: "127.0.0.1", port: 0, local: true, persist: true, persistTo: state,
      vars: { SUBMISSION_ACCESS: access, AUTH_ORIGIN: originValue, AUTH_LOCAL: local, AUTH_SECRET: secret, ...(portalEnv ? { PORTAL_ENV: portalEnv } : {}) },
      logLevel: "none", inspect: false,
      experimental: { forceLocal: true, disableDevRegistry: true, disableExperimentalWarning: true, watch: false },
    });
  }

  const issued = new Map<string, string>();
  async function call<T>(path: string, options: {
    client?: Client; method?: "POST" | "PATCH" | "PUT" | "DELETE"; data?: unknown; origin?: string; status?: number;
    sample?: string; checksum?: string;
    upload?: { bytes: Buffer | ReadableStream<Uint8Array>; type?: string };
    image?: { bytes: Buffer; type: string; extension?: string };
  } = {}) {
    assert.ok(worker);
    const headers = new Headers();
    if (options.method) headers.set("Origin", options.origin ?? origin);
    if (options.data !== undefined) headers.set("Content-Type", "application/json");
    if (options.sample) {
      headers.set("X-Task", "prediction");
      headers.set("X-Filename", options.sample);
    }
    if (options.checksum) headers.set("X-Content-SHA256", options.checksum);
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
    const result = (response.headers.has("X-Job") || response.headers.get("content-type")?.startsWith("image/") || response.headers.has("content-disposition")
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
  await t.test("organizers publish or withdraw the whole private draft with revision checks", async () => {
    const path = "/api/admin/results";
    const post = { method:"POST",client:organizer } as const;
    const teams = ["0.20000001","0.20000002","0.6","0.8"].map((n,i) =>
      ({ name:"Synthetic "+i, affiliation:"Example University", detection:n, tracking:n, prediction:n }));
    const draft = { action:"import",data:{version:"a".repeat(40),teams} };
    const publish = { action:"publish",revision:1 };
    const hidden = async () => assert.deepEqual((await call("/api/results")).result,{boards:null});
    await hidden();
    await denied(path,"AUTHENTICATION_REQUIRED",401);
    await denied(path,"FORBIDDEN",403,{client:team});
    await denied(path,"FORBIDDEN",403,{...post,client:team,data:draft});
    await denied(path,"INVALID_INPUT",400,{...post,data:{...draft,data:{...draft.data,teams:teams.slice(1)}}});
    await call(path,{...post,data:draft});
    await hidden();
    await denied(path,"FORBIDDEN",403,{...post,client:team,data:publish});
    await denied(path,"FORBIDDEN",403,{...post,origin:"https://example.org",data:publish});
    await call(path,{...post,data:publish});
    const {result} = await call<{boards:Record<string,{name:string;percentage:string}[]>}>("/api/results");
    assert.deepEqual(Object.keys(result),["boards"]);
    assert.equal(Object.keys(result.boards).length,3);
    for (const rows of Object.values(result.boards)) {
      assert.equal(rows.length,4);
      assert.deepEqual(rows[2],{name:"Synthetic 1",affiliation:"Example University",rank:3,percentage:"20.0000%"});
    }
    await call(path,{...post,data:{action:"withdraw",revision:2}});
    await denied(path,"INVALID_INPUT",409,{...post,data:publish});
    await hidden();
  });
  await t.test("sample jobs are private, leased once and independent of receipts", async () => {
    const path = "/api/admin/format-checks";
    const sample = Buffer.from("[]");
    const opts = { method: "POST", client: organizer, data: {} } as const;
    await denied(path, "FORBIDDEN", 403, { client: team });
    await denied(path + "/claim", "FORBIDDEN", 403, { ...opts, client: team });
    const before = await dbAction(db => db.prepare("SELECT count(*) n FROM submission_batch").first("n"));
    await call(path, { client: organizer, method: "POST", upload: { bytes: sample }, sample: "synthetic.json" });
    const [a,b] = await Promise.all([call<Buffer>(path + "/claim", opts), call<Buffer>(path + "/claim", opts)]);
    const claimed = a.result ? a : b;
    assert.equal(Number(!!a.result)+Number(!!b.result), 1);
    assert.ok(claimed.result.equals(sample));
    const {id,lease} = JSON.parse(claimed.headers.get("X-Job")!);
    const report = { ...opts, data: { id, lease, result: "passed" } };
    await denied(path + "/result","INVALID_INPUT",400,{ ...report, data: { id, lease, result: "raw diagnostic" } });
    await call(path + "/result", report);
    await denied(path + "/result", "SUBMISSION_CONFLICT", 409, report);
    const view = await call<{samples: {status:string}[]}>(path, { client: organizer });
    assert.equal(view.result.samples[0].status, "passed");
    assert.equal(before, await dbAction(db => db.prepare("SELECT count(*) n FROM submission_batch").first("n")));
    await dbAction(async (db, _photos, bucket) => {
      const key = "preliminary/" + id;
      assert.equal((await bucket.get(key))?.size, sample.length);
      await bucket.delete(key);
      await db.prepare("DELETE FROM format_check WHERE id=?").bind(id).run();
    });
  });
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

  await t.test("private submission API, collection failures, quotas, and persistence", async (submissionTest) => {
    // The earlier authentication cases deliberately exhausted this fixture's identifier throttle.
    await dbAction(async (db) => {
      await db.prepare("DELETE FROM login_attempt WHERE bucket = ?").bind(createHash("sha256").update("demo-team-01").digest("hex")).run();
    });
    await login("demo-team-01", reset.result.temporaryPassword, team);
    const competitionPassword = newPassword();
    await change(team, reset.result.temporaryPassword, competitionPassword);
    const defaults = (await list(team)).policy.tasks;
    for (const task of ["detection", "tracking", "prediction"] as const) {
      assert.equal(defaults[task].maxFiles, 1);
      assert.deepEqual(defaults[task].formats.map(({ extension }) => extension), [task === "prediction" ? ".json" : ".zip"]);
    }
    // Exercise the configurable multi-JSON policy and preserve legacy receipts across the switch back.
    await dbAction(async (db) => {
      await db.batch([
        db.prepare("UPDATE submission_task_format SET extension = '.json' WHERE task IN ('detection','tracking')"),
        db.prepare("UPDATE submission_task_policy SET max_files = 20 WHERE task IN ('detection','tracking')"),
      ]);
    });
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

    const detection = await draftFor(team, "detection", [describeFile("detection-a.json", sample), describeFile("Cafe\u0301 (original).json", nextSample)]);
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
    await denied(filePath(tracking, 0), "INVALID_SUBMISSION_JSON", 422, uploadOptions(team, Buffer.alloc(large.length, 0x2a)));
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
    assert.equal((await call<OrganizerSubmissionList>(adminSubmissions, { client: organizer })).result.submissions.length, 4);
    assert.equal((await call<OrganizerSubmissionList>(`${adminSubmissions}?eligibility=test`, { client: organizer })).result.submissions.length, 1);

    await submissionTest.test("organizer controls, private preview, and retryable verified offline exports", async () => {
      const adminList = async (query = "") =>
        (await call<OrganizerSubmissionList>(adminSubmissions + query, { client: organizer })).result;
      const settingsPath = "/api/admin/competition/settings";
      const getSettings = async () => (await call<CompetitionSettings>(settingsPath, { client: organizer })).result;
      const patch = async (prior: CompetitionSettings, enabled: boolean, closesAt = prior.closesAt, taskEnabled = prior.taskEnabled) =>
        (await call<CompetitionSettings>(settingsPath, {
          client: organizer, method: "PATCH", data: { revision: prior.revision, enabled, closesAt, taskEnabled },
        })).result;
      const prepare = (batchIds: string[], exportId: string = randomUUID(), includeTest = false) =>
        call<PreparedExport>(`${adminSubmissions}/export`, { client: organizer, method: "POST", data: { exportId, batchIds, includeTest } });
      const jobPath = (id: string) => `${adminSubmissions}/export/${id}`;
      const receivedPath = `${adminSubmissions}/${detection.id}`;
      const detail = `${receivedPath}/files/${detection.files[0].id}`;
      const manifestPath = `${receivedPath}/manifest`;
      const overview = (await call<OrganizerOverview>(`${adminSubmissions}/overview`, { client: organizer })).result;
      assert.equal(overview.teams.filter((row) => row.eligibility === "competition").length, 4);
      assert.equal(overview.teams.find((row) => row.id === edited.id)?.activity.find((activity) => activity.task === "prediction")?.finalized, 2);
      assert.equal(overview.teams.find((row) => row.id === edited.id)?.onboardingComplete, true);
      assert.equal((await adminList(`?team=${edited.id}&task=prediction&validation=pending`)).submissions.length, 2);
      assert.equal((await adminList(`?team=${edited.id}&task=tracking`)).submissions[0].id, tracking.id);
      assert.deepEqual((await adminList(`?team=${edited.id}&task=detection`)).submissions[0].receipt, received.receipt);
      assert.equal((await adminList("?status=abandoned")).submissions.length, 2);
      assert.equal((await adminList("?eligibility=test")).submissions[0].id, testDraft.id);
      await denied(settingsPath, "FORBIDDEN", 403, { client: team });
      await denied(manifestPath, "FORBIDDEN", 403, { client: team });
      await denied(`${detail}/preview`, "AUTHENTICATION_REQUIRED", 401);
      const view = (await call<{ batch: SubmissionBatch; teamId: string }>(receivedPath, { client: organizer })).result;
      assert.equal(view.teamId, edited.id);
      assert.equal(view.batch.files[1].filename, "Cafe\u0301 (original).json");
      assert.equal((await call<{ text: string }>(`${detail}/preview`, { client: organizer })).result.text, sample.toString());
      await denied(`${adminSubmissions}/${tracking.id}/files/${tracking.files[0].id}/preview`, "PREVIEW_UNAVAILABLE", 413, { client: organizer });

      const initial = await getSettings();
      const closed = await patch(initial, false);
      assert.ok(Object.values(closed.policy.tasks).every((task) => !task.available));
      await denied(api, "SUBMISSIONS_CLOSED", 409, badManifest([describeFile("disabled.json", sample)]));
      await denied(settingsPath, "SETTINGS_CONFLICT", 409, { client: organizer, method: "PATCH",
        data: { revision: initial.revision, enabled: true, closesAt: null, taskEnabled: initial.taskEnabled } });
      const overdue = await patch(closed, true, new Date(0).toISOString());
      await denied(api, "SUBMISSIONS_CLOSED", 409, badManifest([describeFile("overdue.json", sample)]));
      const trackingClosed = await patch(overdue, true, null, { ...initial.taskEnabled, tracking: false });
      await denied(api, "SUBMISSIONS_CLOSED", 409, badManifest([describeFile("closed-task.json", sample)], "tracking"));
      const allowed = await draftFor(team, "detection", [describeFile("open-task.json", sample)]);
      assert.equal((await adminList("?status=draft")).submissions[0].id, allowed.id);
      await call(pathTo(allowed), { client: team, method: "DELETE" });
      const open = await patch(trackingClosed, true, null, initial.taskEnabled);
      assert.ok(Object.values(open.policy.tasks).every((task) => task.available));

      const manifest = (await call<ExportManifest>(manifestPath, { client: organizer })).result;
      const manifestBatch = manifest.batches[0];
      assert.equal(manifest.version, 1);
      assert.equal(manifestBatch.receiptId, received.receipt.id);
      assert.equal(manifestBatch.teamName, edited.displayName);
      assert.equal(manifestBatch.finalizedAt, received.receipt.finalizedAt);
      assert.equal(manifestBatch.files[1].originalFilename, "Cafe\u0301 (original).json");
      assert.equal(manifestBatch.files[1].sha256, createHash("sha256").update(nextSample).digest("hex"));
      assert.equal(manifestBatch.totalBytes, sample.length + nextSample.length);
      assert.deepEqual(manifest.selectedReceiptIds, [received.receipt.id]);
      await denied(`${adminSubmissions}/export`, "FORBIDDEN", 403,
        { client: organizer, method: "POST", data: { exportId: randomUUID(), batchIds: [testDraft.id] } });
      await denied(`${adminSubmissions}/export`, "FORBIDDEN", 403,
        { client: team, method: "POST", data: { exportId: randomUUID(), batchIds: [detection.id] } });
      const explicitlyTest = (await prepare([testDraft.id], randomUUID(), true)).result;
      assert.equal(explicitlyTest.manifest.batches[0].eligibility, "test");

      const prepared = (await prepare([detection.id])).result;
      const duplicateExport = (await prepare([detection.id], prepared.id)).result;
      assert.deepEqual(duplicateExport, prepared);
      await denied(`${adminSubmissions}/export`, "EXPORT_CONFLICT", 409,
        { client: organizer, method: "POST", data: { exportId: prepared.id, batchIds: [tracking.id] } });
      await denied(jobPath(prepared.id), "FORBIDDEN", 403, { client: team });
      const root = join(state, "organizer-export-output");
      await mkdir(root);
      const inaccessible = () => Promise.reject(new Error("Collision must be refused before downloads"));
      const colliding = structuredClone(prepared);
      const [first, second] = colliding.manifest.batches[0].files;
      second.originalFilename = first.originalFilename.toUpperCase();
      second.relativePath = first.relativePath.slice(0, first.relativePath.lastIndexOf("/") + 1) + second.originalFilename;
      await assert.rejects(exportToDirectory(colliding, root, inaccessible), /collision/);
      const traversing = structuredClone(prepared);
      traversing.manifest.batches[0].files[0].relativePath = "../../outside.json";
      await assert.rejects(exportToDirectory(traversing, root, inaccessible), /Unsafe relative path/);
      await assert.rejects(exportToDirectory(prepared, resolve("."), inaccessible), /outside any Git checkout/);

      async function cli(id: string, output: string) {
        assert.ok(worker);
        const child = spawn(process.execPath, ["--import", "tsx", "scripts/organizer-export.ts",
          "--origin", `http://127.0.0.1:${worker.port}`, "--auth-origin", origin, "--export-id", id, "--out", output],
          { env, stdio: ["pipe", "pipe", "pipe"] });
        let stdout = "";
        let stderr = "";
        child.stdout.setEncoding("utf8").on("data", (chunk) => { stdout += chunk; });
        child.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });
        child.stdin.end(organizerPassword + "\n");
        return new Promise<{ code: number | null; stdout: string; stderr: string }>((done, reject) => {
          const timeout = setTimeout(() => { child.kill(); reject(new Error("Synthetic export command timed out.")); }, 25_000);
          child.on("error", (error) => { clearTimeout(timeout); reject(error); });
          child.on("close", (code) => { clearTimeout(timeout); done({ code, stdout, stderr }); });
        });
      }

      const missing = manifestBatch.files[1].fileId;
      const storedKey = await dbAction(async (db) =>
        db.prepare("SELECT a.object_key FROM submission_attempt a JOIN submission_file f ON a.id = f.attempt_id WHERE f.id = ?")
          .bind(missing).first<string>("object_key"));
      assert.ok(storedKey);
      await dbAction(async (_db, _photos, bucket) => { await bucket.delete(storedKey); });
      try {
        await denied(`${receivedPath}/files/${missing}`, "SUBMISSION_OBJECT_MISSING", 404, { client: organizer });
        const partial = await cli(prepared.id, root);
        assert.equal(partial.code, 1);
        assert.match(partial.stdout, /Verified 1\/2/);
        assert.match(partial.stderr, /stored file is missing/);
        assert.deepEqual(await readdir(root), []);
        assert.equal((await call<PreparedExport>(jobPath(prepared.id), { client: organizer })).result.status, "failed");
      } finally {
        await dbAction(async (_db, _photos, bucket) => {
          await bucket.put(storedKey, new Uint8Array(nextSample), { httpMetadata: { contentType: "application/json" } });
        });
      }

      const complete = await cli(prepared.id, root);
      assert.equal(complete.code, 0, complete.stderr.replaceAll(organizerPassword, "[redacted]"));
      assert.match(complete.stdout, /Verified export saved/);
      const bundle = join(root, `cdc-export-${prepared.id}`, "bundle");
      const saved = JSON.parse(await readFile(join(bundle, "manifest.json"), "utf8")) as ExportManifest;
      assert.ok(saved.exportedAt?.endsWith("Z"));
      assert.deepEqual(saved.batches, prepared.manifest.batches);
      assert.deepEqual(await readFile(join(bundle, manifestBatch.files[0].relativePath)), sample);
      assert.deepEqual(await readFile(join(bundle, manifestBatch.files[1].relativePath)), nextSample);
      assert.equal((await call<PreparedExport>(jobPath(prepared.id), { client: organizer })).result.status, "completed");
      await assert.rejects(exportToDirectory(prepared, root, inaccessible), /already exists/);

      const multiple = (await prepare([tracking.id, detection.id])).result;
      assert.deepEqual(new Set(multiple.manifest.batches.map((batch) => batch.task)), new Set(["tracking", "detection"]));
      assert.ok(multiple.manifest.batches.every((batch) => batch.eligibility === "competition"));
      assert.equal((await cli(multiple.id, root)).code, 0);
      const largePath = multiple.manifest.batches.find((batch) => batch.task === "tracking")!.files[0].relativePath;
      assert.deepEqual(await readFile(join(root, `cdc-export-${multiple.id}`, "bundle", largePath)), large);

      await restart();
      assert.equal((await getSettings()).revision, open.revision);
      assert.equal((await call<PreparedExport>(jobPath(multiple.id), { client: organizer })).result.status, "completed");
      const events = await dbAction(async (db) => (await db.prepare(
        "SELECT operation, outcome, receipt_ids FROM organizer_operation WHERE target = ? ORDER BY id").bind(prepared.id)
        .all<{ operation: string; outcome: string; receipt_ids: string }>()).results);
      assert.deepEqual(events.map(({ outcome }) => outcome), ["prepared", "failed", "completed"]);
      assert.ok(events.every(({ operation, receipt_ids }) => operation === "submission_export" && receipt_ids === JSON.stringify([received.receipt.id])));
      const eventsCount = await dbAction(async (db) => db.prepare(
        "SELECT COUNT(*) AS count FROM organizer_operation WHERE operation = 'competition_settings' AND actor_id = ?")
        .bind((await call<AccountResponse>("/api/me", { client: organizer })).result.account.id).first<number>("count"));
      assert.equal(eventsCount, 4);
    });
  });

  await dbAction(async (db) => { await db.prepare("INSERT INTO synthetic_storage_fault VALUES (2)").run(); });
  const resetTest = async () => (await call<TestAccountResetResponse>("/api/admin/test-account/reset",
    { client: organizer, method: "POST" })).result;
  const firstReset = await resetTest();
  assert.equal(firstReset.cleanupPending, 1);
  assert.equal((await list(testTeam)).submissions.length, 0);
  assert.equal((await objects()).length, competitionObjects.length + 1);
  const retriedReset = await resetTest();
  assert.equal(retriedReset.cleanupPending, 0);
  const resetProfile = retriedReset.profile;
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

  await t.test("ZIP transport, policy transitions, persistent receipts and original offline files", async () => {
    const old = (await list(team)).submissions.find(({ receipt }) => receipt.task === "detection")!;
    const stale = await draftFor(team, "tracking", [describeFile("legacy.json", sample)]);
    await transfer(team, stale, 0);
    await dbAction(async (db) => {
      await db.batch([
        db.prepare("UPDATE submission_task_format SET extension = '.zip' WHERE task IN ('detection','tracking')"),
        db.prepare("UPDATE submission_task_policy SET max_files = 1"),
      ]);
    });
    await denied(`${pathTo(stale)}/finalize`, "UNSUPPORTED_SUBMISSION_FILE", 415, { client: team, method: "POST" });
    await call(pathTo(stale), { client: team, method: "DELETE" });
    const legacy = (await call<{ batch: SubmissionBatch }>(`${api}/${old.id}`, { client: team })).result.batch;
    assert.deepEqual(legacy.received, old);
    assert.ok((await call<Buffer>(filePath(legacy, 0), { client: team })).result.equals(sample));

    const zip = "application/zip";
    const detection = { filename: "Images.ZIP", mediaType: zip, byteLength: 4_194_304 };
    const prediction = describeFile("prediction.json", sample);
    const post = (task: CompetitionTask, ...files: typeof detection[]) => ({ client: team, method: "POST" as const, data: { task, files } });
    await denied(api, "UNSUPPORTED_SUBMISSION_FILE", 415, post("detection", prediction));
    await denied(api, "UNSUPPORTED_SUBMISSION_FILE", 415, post("prediction", detection));
    await denied(api, "UNSUPPORTED_SUBMISSION_FILE", 415, post("tracking", { ...detection, mediaType: prediction.mediaType }));
    await denied(api, "SUBMISSION_TOO_LARGE", 413, post("tracking", { ...detection, byteLength: detection.byteLength + 1 }));
    await denied(api, "SUBMISSION_LIMIT", 409, post("detection", detection, { ...detection, filename: "extra.zip" }));
    const invalid = await draftFor(team, "tracking", [{ ...detection, byteLength: 128 }]);
    const corrupt = syntheticArchive("a.json", 128);
    corrupt[corrupt.length - 22] = 0;
    const badDirectory = syntheticArchive("a.json", 128);
    badDirectory[badDirectory.readUInt32LE(badDirectory.length - 6)] = 0;
    await denied(filePath(invalid, 0), "SUBMISSION_TOO_LARGE", 413, uploadOptions(team, Buffer.alloc(129), zip));
    for (const bytes of [Buffer.alloc(128), corrupt, badDirectory]) {
      await denied(filePath(invalid, 0), "INVALID_SUBMISSION_ZIP", 422, uploadOptions(team, bytes, zip));
    }
    await denied(`${pathTo(invalid)}/finalize`, "SUBMISSION_INCOMPLETE", 409, { client: team, method: "POST" });
    await call(pathTo(invalid), { client: team, method: "DELETE" });

    const receipts = new Map<string, { submission: ReceivedSubmission; filename: string; bytes: Buffer }>();
    for (const [task, filename, bytes] of [
      ["detection", detection.filename, syntheticArchive("images/frame.json", detection.byteLength)],
      ["tracking", "chunks.zip", syntheticArchive("chunks/001.json", 8_388_608)],
      ["prediction", prediction.filename, sample],
    ] as const) {
      if (task === "tracking") await dbAction(async (db) => {
        await db.prepare("UPDATE submission_settings SET max_file_bytes = 8388608").run();
      });
      const mediaType = task === "prediction" ? prediction.mediaType : zip;
      const draft = await draftFor(team, task, [{ filename, byteLength: bytes.length, mediaType }]);
      const options = uploadOptions(team, bytes, mediaType);
      if (task === "tracking") {
        await denied(filePath(draft, 0), "SUBMISSION_UNAVAILABLE", 503, { ...options, checksum: "0".repeat(64) });
        await denied(pathTo(draft) + "/finalize", "SUBMISSION_INCOMPLETE", 409, { client: team, method: "POST" });
      }
      const uploaded = (await call<{ batch: SubmissionBatch }>(filePath(draft, 0),
        { ...options, checksum: createHash("sha256").update(bytes).digest("hex") })).result.batch;
      assert.equal(uploaded.status, "ready");
      assert.equal(uploaded.files[0].transportStatus, task === "prediction" ? "json_syntax_checked" : "zip_signature_checked");
      const submission = await finalize(team, draft);
      assert.deepEqual(await finalize(team, draft), submission);
      assert.equal(submission.validationStatus, "pending");
      assert.equal(submission.evaluationStatus, "not_evaluated");
      assert.equal(submission.receipt.status, "received");
      assert.equal(submission.receipt.task, task);
      await denied(filePath(draft, 0), "NOT_FOUND", 404, { client: testTeam });
      receipts.set(draft.id, { submission, filename, bytes });
    }
    await dbAction(async (db) => { await db.prepare("UPDATE submission_settings SET max_file_bytes = 4194304").run(); });
    await restart();
    assert.deepEqual((await list(team)).selectedReceipts, {});
    await dbAction(async db => { await db.prepare("UPDATE submission_settings SET select_latest=1").run(); });
    const history = await list(team);
    for (const {submission} of receipts.values()) {
      assert.equal(history.selectedReceipts[submission.receipt.task], submission.receipt.id);
    }
    assert.deepEqual((await list(testTeam)).selectedReceipts, {});
    await dbAction(async db => { await db.prepare("UPDATE submission_settings SET select_latest=0").run(); });
    const job = (await call<PreparedExport>(`${adminSubmissions}/export`, { client: organizer, method: "POST",
      data: { exportId: randomUUID(), batchIds: [...receipts.keys()] } })).result;
    assert.equal(job.manifest.batches.length, 3);
    const bundle = await exportToDirectory(job, state, (path) =>
      fetch(`http://127.0.0.1:${worker!.port}${path}`, { headers: { Cookie: organizer.cookie! } }));
    for (const batch of job.manifest.batches) {
      const { submission, filename, bytes } = receipts.get(batch.batchId)!;
      assert.deepEqual(history.submissions.find(({ id }) => id === batch.batchId), submission);
      assert.equal(batch.teamId, edited.id);
      assert.equal(batch.receiptId, submission.receipt.id);
      const [file] = batch.files;
      assert.equal(file.originalFilename, filename);
      assert.equal(file.byteLength, bytes.length);
      assert.equal(file.sha256, createHash("sha256").update(bytes).digest("hex"));
      assert.ok((await readFile(join(bundle, file.relativePath))).equals(bytes));
    }
  });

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

  await dbAction(async db => { await db.prepare("UPDATE login_attempt SET window_start=0").run(); });
  await denied("/api/auth/login", "INVALID_CREDENTIALS", 401,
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
        if (route.request().method() === "PUT" && ++attempts === 1) {
          await route.fulfill({ status: 503, json: { error: { code: "SUBMISSION_UNAVAILABLE", message: "Synthetic interrupted transfer." } } });
        } else await route.continue();
      });
      const previewSample = Buffer.from(JSON.stringify({ synthetic: "<b>escaped text</b>" }));
      const chooseArchive = detectionSection.getByLabel(/Choose a file for Fish detection/i);
      await expect(chooseArchive).toHaveAttribute("accept", ".zip");
      await expect(page.getByLabel(/Choose a file for Fish tracking/i)).toHaveAttribute("accept", ".zip");
      await chooseArchive.setInputFiles({ name: "browser-a.zip", mimeType: "application/x-zip-compressed",
        buffer: syntheticArchive("images/001.json") });
      await expect(detectionSection.getByText(/1 selected/)).toBeVisible();
      await detectionSection.getByRole("button", { name: "Upload selected files" }).click();
      await expect(detectionSection.getByText(/Transfer failed/)).toBeVisible();
      await expect(detectionSection.getByRole("button", { name: "Finalize batch" })).toBeDisabled();
      await detectionSection.getByRole("button", { name: "Retry browser-a.zip" }).click();
      await expect(detectionSection.getByText(/1 uploaded/)).toBeVisible();
      assert.equal(attempts, 2, "Retry should transfer only the failed file");
      await expect(page.getByText("No finalized submissions yet.")).toBeVisible();
      await detectionSection.getByRole("button", { name: "Finalize batch" }).click();
      await expect(page.getByText(/Batch received. Receipt/)).toBeVisible();
      await page.reload();
      const receiptList = page.getByRole("region", { name: "Submission history" });
      await expect(receiptList.getByText(/Synthetic Browser Team.*HST/)).toBeVisible();
      await expect(receiptList.getByText("Format validation pending")).toBeVisible();
      await expect(receiptList.getByText("Evaluation not started")).toBeVisible();
      await receiptList.getByRole("button", { name: "Copy receipt ID" }).click();
      await expect(receiptList.getByRole("status")).toContainText(/Receipt ID copied|Select the receipt ID/);
      await receiptList.getByRole("button", { name: "Show files" }).click();
      await expect(receiptList.getByRole("link", { name: "browser-a.zip" })).toBeVisible();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));

      await page.getByRole("checkbox", { name: /independently invented synthetic data/ }).check();
      const predictionSection = page.getByRole("region", { name: "Motion prediction" });
      const choosePrediction = predictionSection.getByLabel(/Choose a file for Motion prediction/i);
      await expect(choosePrediction).toHaveAttribute("accept", ".json");
      await choosePrediction.setInputFiles({ name: "browser-b.json", mimeType: "application/json", buffer: previewSample });
      await predictionSection.getByRole("button", { name: "Upload selected files" }).click();
      await predictionSection.getByRole("button", { name: "Finalize batch" }).click();
      await expect(receiptList.getByRole("button", { name: "Copy receipt ID" })).toHaveCount(2);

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
      const competitionTeams = page.getByRole("region", { name: "Competition teams", exact: true });
      await expect(competitionTeams.getByRole("heading", { level: 3 })).toHaveCount(4);
      await page.getByRole("button", { name: "Edit availability" }).click();
      let availability = page.getByRole("dialog", { name: "Change submission availability?" });
      await availability.getByLabel("Enable submission collection").uncheck();
      await availability.getByRole("button", { name: "Apply availability change" }).click();
      await expect(page.getByText("Submission availability saved.")).toBeVisible();
      await expect(page.getByText(/Fish detection · Closed/)).toBeVisible();
      await page.getByRole("button", { name: "Edit availability" }).click();
      availability = page.getByRole("dialog", { name: "Change submission availability?" });
      await availability.getByLabel("Enable submission collection").check();
      await availability.getByRole("button", { name: "Apply availability change" }).click();
      await expect(page.getByText(/Fish detection · Open/)).toBeVisible();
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
      await expect(page.getByRole("heading", { name: "Submission management" })).toBeVisible();
      await page.getByLabel("Task", { exact: true }).selectOption("prediction");
      const receivedBatch = page.getByRole("row").filter({ hasText: "Synthetic Browser Team" });
      await receivedBatch.getByRole("checkbox", { name: /Select receipt/ }).check();
      await page.getByRole("button", { name: "Prepare export", exact: true }).click();
      await expect(page.getByText(/Export prepared · 1 receipt/)).toBeVisible();
      await receivedBatch.getByRole("button", { name: "Show files" }).click();
      const filesDialog = page.getByRole("dialog", { name: "Submission files" });
      await filesDialog.getByRole("button", { name: "Preview JSON" }).first().click();
      await expect(filesDialog.locator("pre")).toHaveText(previewSample.toString());
      await expect(filesDialog.locator("pre b")).toHaveCount(0);
      const download = page.waitForEvent("download");
      await filesDialog.getByRole("link", { name: "browser-b.json" }).click();
      assert.equal((await download).suggestedFilename(), "browser-b.json");
      await filesDialog.getByRole("button", { name: "Close" }).click();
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
      await expect(page.getByText(/authentication service is unavailable/i)).toBeVisible();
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

  await t.test("managed first-use keys and production onboarding locks", async () => {
    const key = newPassword();
    const organizerKey = newPassword();
    const codec = credentialCodec(true);
    await dbAction(async (db) => {
      await db.batch([
        db.prepare(`UPDATE "account" SET password = ? WHERE userId = ?`).bind(await codec.hash(key), testAccount.id),
        db.prepare(`UPDATE portal_account SET must_change_password = 1 WHERE user_id = ?`).bind(testAccount.id),
        db.prepare(`UPDATE "account" SET password = ? WHERE userId = (SELECT user_id FROM portal_account WHERE role = 'organizer')`)
          .bind(await codec.hash(organizerKey)),
      ]);
    });
    await restart(secureOrigin, "false", "production");
    const client: Client = {};
    await login("demo-test", key, client, secureOrigin);
    await denied("/api/team/profile", "PASSWORD_CHANGE_REQUIRED", 403, { client });
    const offer = (await call<{ key: string; proof: string }>("/api/auth/access-key", { client, method: "POST", origin: secureOrigin })).result;
    await denied("/api/auth/change-password", "INVALID_INPUT", 400, { client, method: "POST", origin: secureOrigin,
      data: { currentPassword: key, newPassword: newPassword(), proof: offer.proof } });
    assert.equal((await call<AccountResponse>("/api/auth/session", { client })).result.account.mustChangePassword, true);
    await denied("/api/dataset", "PASSWORD_CHANGE_REQUIRED", 403, { client });
    await denied("/api/submissions", "PASSWORD_CHANGE_REQUIRED", 403, { client, method: "POST", origin: secureOrigin });
    const rotation = (await call<AccountResponse>("/api/auth/change-password", { client, method: "POST", origin: secureOrigin,
      data: { currentPassword: key, newPassword: offer.key, proof: offer.proof } })).result;
    assert.equal(rotation.account.mustChangePassword, false);
    const policy = (await call<TeamSubmissions>("/api/submissions", { client })).result.policy;
    assert.ok(Object.values(policy.tasks).every(({ available }) => !available));
    await denied("/api/submissions", "SUBMISSIONS_CLOSED", 409, { client, method: "POST", origin: secureOrigin });
    await denied("/api/team/photo", "FORBIDDEN", 403, { client, method: "PUT", origin: secureOrigin,
      image: { bytes: photos.png, type: "image/png" } });
    const dataset = (await call<{ state: string }>("/api/dataset", { client })).result;
    assert.equal(dataset.state, "pending");
    const admin: Client = {};
    const organizerId = (await login("demo-organizer", organizerKey, admin, secureOrigin)).result.account.id;
    const overview = (await call<OrganizerOverview>("/api/admin/submissions/overview", { client: admin })).result;
    assert.equal(overview.teams.filter((team) => team.eligibility === "competition").length, 4);
    assert.equal(overview.settings.collectionLocked, true);
    await denied("/api/admin/competition/settings", "SUBMISSIONS_CLOSED", 409, { client: admin, method: "PATCH", origin: secureOrigin });

    await restart(secureOrigin, "false", "production", "enabled");
    const unlocked = (await call<OrganizerOverview>("/api/admin/submissions/overview", { client: admin })).result;
    assert.ok(!unlocked.settings.collectionLocked);
    const { revision, taskEnabled } = unlocked.settings;
    await denied("/api/admin/competition/settings", "INVALID_INPUT", 400, { client: admin, method: "PATCH",
      origin: secureOrigin, data: { revision, enabled: true, taskEnabled, closesAt: null } });
    assert.equal((await call<TeamSubmissions>("/api/submissions", { client })).result.syntheticOnly, true);
    await denied("/api/team/photo", "FORBIDDEN", 403, { client, method: "PUT", origin: secureOrigin,
      image: { bytes: photos.png, type: "image/png" } });
    await restart(secureOrigin, "false", "production");
    // Use the synthetic staging identity in the production-mode Worker.
    const recovery = await dbAction(async (db) => {
      const rows = (await db.prepare(provisioningInventory).all<Parameters<typeof organizerRecoveryPlan>[1][number]>()).results;
      await assert.rejects(organizerRecoveryPlan("staging", rows, testAccount.id));
      const plan = await organizerRecoveryPlan("staging", rows, organizerId);
      await db.prepare(plan.sql).run();
      await assert.rejects(db.prepare(plan.sql).run());
      assert.equal(await db.prepare("SELECT count(*) AS n FROM security_event WHERE kind='operator_recovery' AND target_id=?")
        .bind(organizerId).first("n"), 1);
      return plan.credentials[0].temporaryAccessKey;
    });
    sensitive.add(recovery);
    await denied("/api/auth/session", "SESSION_EXPIRED", 401, { client: admin });
    await denied("/api/auth/login", "INVALID_CREDENTIALS", 401, { method: "POST", origin: secureOrigin,
      data: { identifier: "demo-organizer", password: organizerKey } });
    const recovered: Client = {};
    const restored = (await login("demo-organizer", recovery, recovered, secureOrigin)).result.account;
    assert.equal(restored.id, organizerId);
    assert.equal(restored.mustChangePassword, true);
    await denied("/api/admin/accounts", "PASSWORD_CHANGE_REQUIRED", 403, { client: recovered });
    const fresh = (await call<{ key: string; proof: string }>("/api/auth/access-key", { client: recovered, method: "POST", origin: secureOrigin })).result;
    await call("/api/auth/change-password", { client: recovered, method: "POST", origin: secureOrigin,
      data: { currentPassword: recovery, newPassword: fresh.key, proof: fresh.proof } });
    await call("/api/admin/accounts", { client: recovered });
    await denied("/api/auth/login", "INVALID_CREDENTIALS", 401, { method: "POST", origin: secureOrigin,
      data: { identifier: "demo-organizer", password: recovery } });

    const ids = ["01", "02", "03", "04"].map(n => "demo-team-" + n);
    const keys = ids.map(() => newPassword());
    await dbAction(async db => {
      await db.prepare("DELETE FROM login_attempt").run();
      for (const [i, id] of ids.entries()) {
        await db.prepare('UPDATE "account" SET password=? WHERE userId=(SELECT user_id FROM portal_account WHERE login_identifier=?)')
          .bind(await codec.hash(keys[i]), id).run();
      }
    });
    const clients = ids.map((): Client => ({}));
    await Promise.all(ids.map((id, i) => login(id, keys[i], clients[i], secureOrigin)));
    const release = randomUUID();
    const file = randomUUID();
    await dbAction(async db => {
      await db.prepare(`INSERT INTO dataset_release(id,audience,title,release_at,expected_files,created_at,updated_at)
        VALUES (?, 'competition', 'Synthetic early', '2026-12-15T19:59:59.999Z', 1, 'now', 'now')`).bind(release).run();
      await db.prepare(`INSERT INTO dataset_file(id,release_id,filename,media_type,byte_length,etag,sha256)
        VALUES (?, ?, 'fixture.txt', 'text/plain', 1, ?, ?)`).bind(file, release, "a".repeat(32), "b".repeat(64)).run();
    });
    await denied(`/api/admin/datasets/${release}`, "DATASET_NOT_READY", 409, { client: recovered, method: "PATCH",
      origin: secureOrigin, data: { state: "ready", revision: 1 } });
    await dbAction(db => db.prepare("UPDATE dataset_release SET state='ready' WHERE id=?").bind(release).run());
    assert.equal((await call<{state: string}>("/api/dataset", { client: clients[0] })).result.state, "unavailable");
    await denied(`/api/dataset/files/${file}`, "DATASET_CLOSED", 403, { client: clients[0] });
    await dbAction(async db => {
      await db.prepare("UPDATE login_attempt SET attempts=60 WHERE bucket='global'").run();
    });
    await denied("/api/auth/login", "RATE_LIMITED", 429, { method: "POST", origin: secureOrigin, data: { identifier: ids[0], password: keys[0] } });
    await dbAction(async db => {
      await db.prepare("UPDATE login_attempt SET window_start=0 WHERE bucket='global'").run();
    });
    await login(ids[0], keys[0], {}, secureOrigin);
  });
});
