import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { chromium, expect } from "@playwright/test";
import { getPlatformProxy, unstable_dev, type Unstable_DevWorker } from "wrangler";
import { datasetObjectKey } from "../backend/dataset-manifest";
import { provisionLocalAccounts } from "../backend/provision";
import type { AccountResponse, AuthErrorResponse, TemporaryPasswordResponse } from "../src/services/auth/contracts";
import type { DatasetStatus, DatasetVerification, OrganizerDatasets } from "../src/services/dataset/contracts";

const exec = promisify(execFile);
const config = resolve("backend/wrangler.jsonc");
const fixture = Buffer.alloc(16 * 1024 * 1024 + 16).map((_, index) => index % 251);
const sha256 = createHash("sha256").update(fixture).digest("hex");
const newPassword = () => randomBytes(24).toString("base64url");

test("local dataset approval, time gates, private R2 streaming, and four-team recovery", { timeout: 140_000 }, async (t) => {
  const state = await mkdtemp(join(tmpdir(), "cdc-dataset-"));
  const probe = createServer();
  await new Promise<void>((done) => probe.listen(0, "127.0.0.1", done));
  const address = probe.address();
  assert.ok(address && typeof address !== "string");
  const origin = `http://127.0.0.1:${address.port}`;
  await new Promise<void>((done) => probe.close(() => done()));
  const secret = newPassword();
  const envFile = join(state, "worker.env");
  await writeFile(envFile, `AUTH_SECRET=${secret}\n`, { mode: 0o600 });
  const env = { ...process.env, WRANGLER_SEND_METRICS: "false", NEXT_TELEMETRY_DISABLED: "1" };
  let worker: Unstable_DevWorker | undefined;
  t.after(async () => {
    await worker?.stop();
    await rm(state, { recursive: true, force: true });
  });

  await exec(process.execPath, [
    "node_modules/wrangler/bin/wrangler.js", "d1", "migrations", "apply", "DB",
    "--config", config, "--local", "--persist-to", state,
  ], { env, timeout: 30_000 });

  async function withBindings<T>(fn: (db: D1Database, bucket: R2Bucket) => Promise<T>) {
    const proxy = await getPlatformProxy<{ DB: D1Database; DATASETS: R2Bucket }>({
      configPath: config, envFiles: [envFile], persist: { path: join(state, "v3") }, remoteBindings: false,
    });
    try { return await fn(proxy.env.DB, proxy.env.DATASETS); }
    finally { await proxy.dispose(); }
  }

  async function restart() {
    await worker?.stop();
    worker = await unstable_dev("backend/index.ts", {
      config, envFiles: [envFile], ip: "127.0.0.1", port: 0, local: true, persist: true, persistTo: state,
      vars: { AUTH_ORIGIN: origin, AUTH_LOCAL: "true", AUTH_SECRET: secret }, logLevel: "none", inspect: false,
      experimental: { forceLocal: true, disableDevRegistry: true, disableExperimentalWarning: true, watch: false },
    });
  }

  const secrets = new Set<string>();
  const issued = new Map<string, string>();
  await withBindings(async (db) => provisionLocalAccounts(db, async (accounts) => {
    assert.equal(accounts.length, 6);
    for (const account of accounts) { issued.set(account.identifier, account.temporaryPassword); secrets.add(account.temporaryPassword); }
  }));
  await restart();

  interface Client { cookie?: string; account?: AccountResponse["account"]; credential?: string }
  async function call(path: string, expected: number, client?: Client, options: {
    method?: "GET" | "HEAD" | "POST" | "PATCH" | "PUT"; data?: unknown; headers?: Record<string, string>; error?: string;
  } = {}) {
    const method = options.method ?? "GET";
    const headers = new Headers(options.headers);
    if (!["GET", "HEAD"].includes(method)) headers.set("Origin", origin);
    if (client?.cookie) headers.set("Cookie", client.cookie);
    if (options.data !== undefined) headers.set("Content-Type", "application/json");
    const response = await fetch(`http://127.0.0.1:${worker!.port}${path}`, {
      method, headers, body: options.data === undefined ? undefined : JSON.stringify(options.data), signal: AbortSignal.timeout(10_000),
    });
    const setCookie = response.headers.getSetCookie().find((value) => value.startsWith("cdc_auth.session_token="));
    if (client && setCookie) client.cookie = setCookie.split(";")[0];
    if (response.status !== expected) {
      const error = await response.json().catch(() => null) as AuthErrorResponse | null;
      assert.fail(`${method} ${path} returned ${response.status}, expected ${expected}. ${error?.error?.code ?? ""}`);
    }
    if (options.error) assert.equal(((await response.json()) as AuthErrorResponse).error.code, options.error);
    return response;
  }

  async function login(identifier: string): Promise<Client> {
    const client: Client = { credential: newPassword() };
    secrets.add(client.credential!);
    const initial = issued.get(identifier);
    assert.ok(initial);
    const temporary = await call("/api/auth/login", 200, client, { method: "POST", data: { identifier, password: initial } });
    assert.equal((await temporary.json() as AccountResponse).account.mustChangePassword, true);
    await call("/api/dataset", 403, client, { error: "PASSWORD_CHANGE_REQUIRED" });
    const rotated = await call("/api/auth/change-password", 200, client, {
      method: "POST", data: { currentPassword: initial, newPassword: client.credential },
    });
    client.account = (await rotated.json() as AccountResponse).account;
    assert.equal(client.account.mustChangePassword, false);
    return client;
  }

  const teams=await Promise.all(["01", "02", "03", "04"].map((number) => login(`demo-team-${number}`)));
  const [team, incomplete] = teams;
  const organizer = await login("demo-organizer");
  const testTeam = await login("demo-test");

  async function status(client: Client) { return (await (await call("/api/dataset", 200, client)).json()) as DatasetStatus; }
  await call("/api/dataset", 401, undefined, { error: "AUTHENTICATION_REQUIRED" });
  await call("/api/dataset", 403, organizer, { error: "FORBIDDEN" });
  assert.deepEqual(await status(team), { state: "pending", releaseAt: null });
  const aged = new Date(Date.now() + 25 * 60_000).toISOString();
  await withBindings(db => db.prepare('UPDATE "session" SET expiresAt=? WHERE userId=?').bind(aged, team.account!.id).run());
  await status(team);
  const renewed = await withBindings(db => db.prepare('SELECT expiresAt FROM "session" WHERE userId=?').bind(team.account!.id).first<string>("expiresAt"));
  assert.ok(renewed && Date.parse(renewed) > Date.parse(aged));
  const profile = await (await call("/api/team/profile", 200, team)).json() as { profile: { revision: string } };
  await call("/api/team/profile", 200, team, { method: "PUT", data: {
    revision: profile.profile.revision, displayName: "Synthetic Dataset Team", biography: "",
    members: [{ name: "Synthetic team member", affiliations: ["Synthetic Univ"] }],
  } });

  async function stage(audience: "competition" | "test", timestamp: number, expectedFiles = 1) {
    const release = { id: randomUUID(), file: randomUUID(), timestamp: new Date(timestamp).toISOString() };
    const now = new Date().toISOString();
    await withBindings(async (db, bucket) => {
      const object = await bucket.put(datasetObjectKey(release.id, release.file), new Uint8Array(fixture), {
        sha256, customMetadata: { sha256 }, httpMetadata: { contentType: "application/octet-stream" },
      });
      await db.batch([
        db.prepare(`INSERT INTO dataset_release (id, audience, title, release_at, expected_files, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(release.id, audience, "Synthetic dataset fixture", release.timestamp, expectedFiles, now, now),
        db.prepare(`INSERT INTO dataset_file (id, release_id, filename, media_type, byte_length, etag, sha256)
          VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(release.file, release.id, "Synthetic package.bin", "application/octet-stream", fixture.length, object.etag, sha256),
      ]);
    });
    return release;
  }
  function paths(release: Awaited<ReturnType<typeof stage>>) {
    const admin = `/api/admin/datasets/${release.id}`;
    return { admin, verify: admin + "/verify", preview: `${admin}/files/${release.file}`, file: `/api/dataset/files/${release.file}` };
  }
  async function revise(release: Awaited<ReturnType<typeof stage>>, state: "ready" | "suspended", expected = 200, error?: string) {
    const current = await (await call(paths(release).admin, 200, organizer)).json() as { revision: number };
    await call(paths(release).admin, expected, organizer, { method: "PATCH", data: { state, revision: current.revision }, error });
    return current.revision;
  }

  const partial = await stage("competition", Date.now() - 60_000, 2);
  const { complete } = (await (await call(paths(partial).verify, 200, organizer)).json()) as DatasetVerification;
  assert.equal(complete, false);
  await revise(partial, "ready", 409, "DATASET_NOT_READY");
  assert.equal((await status(team)).state, "pending");
  const future = await stage("competition", Date.now() + 86_400_000);
  const adminPreview = await call(paths(future).preview, 200, organizer);
  assert.deepEqual(Buffer.from(await adminPreview.arrayBuffer()), fixture);
  await call(paths(future).preview, 403, team, { error: "FORBIDDEN" });
  const revision = await revise(future, "ready");
  await call(paths(future).admin, 409, organizer, { method: "PATCH", data: { state: "suspended", revision }, error: "DATASET_CONFLICT" });
  assert.deepEqual(await status(team), { state: "scheduled", releaseAt: future.timestamp });
  await call(paths(future).file, 403, team, { error: "DATASET_CLOSED" });
  await call(paths(future).file, 401, undefined, { error: "AUTHENTICATION_REQUIRED" });
  assert.equal((await status(testTeam)).state, "pending");

  const frontend = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", String(address.port)], {
    env: { ...env, CDC_APP_MODE: "backend", CDC_AUTH_WORKER_PORT: String(worker!.port), CDC_BASE_PATH: "" }, stdio: "ignore",
  });
  t.after(() => {
    if (frontend.exitCode !== null) return;
    return new Promise<void>((done) => { frontend.once("exit", () => done()); if (!frontend.kill()) done(); });
  });
  for (let tries = 0; ; tries++) {
    const response = await fetch(origin + "/api/health", { signal: AbortSignal.timeout(1500) }).catch(() => null);
    if (response?.ok) break;
    if (tries === 50) assert.fail("Local portal did not start");
    await new Promise((done) => setTimeout(done, 200));
  }

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const setBrowserCookie = async (client: Client) => {
      const value = client.cookie!.slice("cdc_auth.session_token=".length);
      await page.context().addCookies([{ name: "cdc_auth.session_token", value, url: origin }]);
    };
    await setBrowserCookie(incomplete);
    await page.clock.install({ time: new Date("2099-01-01T00:00:00Z") });
    let reads = 0;
    page.on("request", request => { if (request.url().endsWith("/api/dataset")) reads++; });
    await page.goto(origin + "/dashboard");
    await expect(page.getByRole("heading", { name: "Competition data" })).toBeVisible();
    await expect(page.getByText("Release scheduled")).toBeVisible();
    await expect(page.getByRole("list", { name: "Dataset files" })).toHaveCount(0);

    const initialReads = reads;
    await page.clock.fastForward(31 * 60 * 1000);
    assert.equal(reads, initialReads);

    const ready = await stage("competition", Date.now() - 60_000);
    await revise(ready, "ready", 409, "DATASET_CONFLICT");
    await revise(future, "suspended");

    const adminPage = await browser.newPage();
    await adminPage.context().addCookies([{ name: "cdc_auth.session_token", value: organizer.cookie!.slice("cdc_auth.session_token=".length), url: origin }]);
    await adminPage.goto(origin + "/admin");
    await expect(adminPage.getByRole("heading", { name: "Dataset releases" })).toBeVisible();
    await adminPage.getByLabel("Release and audience").selectOption(ready.id);
    await adminPage.getByRole("button", { name: "Verify staged files" }).click();
    await expect(adminPage.getByText("The complete staged inventory matches private storage.")).toBeVisible();
    await adminPage.getByRole("button", { name: "Review release approval" }).click();
    const confirm = adminPage.getByRole("dialog");
    await expect(confirm.getByRole("heading", { name: "Approve the dataset release?" })).toBeVisible();
    for (const text of ["Synthetic dataset fixture", "Competition teams", "1 of 1 files", "HST", ready.timestamp, "Inventory verified"]) {
      await expect(confirm).toContainText(text);
    }
    await confirm.getByRole("button", { name: "Approve release" }).click();
    await expect(confirm).toHaveCount(0);
    await page.getByRole("button", { name: "Refresh dataset status" }).click();
    await expect(page.getByText("Dataset available")).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 12_000 }),
      page.getByRole("button", { name: "Download Synthetic package.bin" }).click(),
    ]);
    assert.equal(download.suggestedFilename(), "Synthetic package.bin");
    assert.equal(await download.failure(), null);

    const digests = await Promise.all(teams.map(async (client) => {
      const metadata = await status(client);
      assert.equal(metadata.state, "available");
      assert.equal(metadata.release!.files[0].sha256, sha256);
      assert.ok(!JSON.stringify(metadata).includes("datasets/"));
      const response = await call(paths(ready).file, 200, client);
      assert.match(response.headers.get("content-disposition") ?? "", /attachment.*Synthetic%20package/);
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.equal(response.headers.get("content-type"), "application/octet-stream");
      assert.equal(response.headers.get("x-content-sha256"), sha256);
      assert.equal(response.headers.get("content-length"), String(fixture.length));
      return createHash("sha256").update(Buffer.from(await response.arrayBuffer())).digest("hex");
    }));
    assert.ok(digests.every((digest) => digest === sha256));
    await call(`/api/dataset/files/${randomUUID()}`, 404, team, { error: "NOT_FOUND" });
    await call(`/api/${datasetObjectKey(ready.id, ready.file)}`, 404, team, { error: "NOT_FOUND" });

    const partialResponse = await call(paths(ready).file, 200, team);
    const reader = partialResponse.body!.getReader();
    const first = (await reader.read()).value!;
    assert.ok(first.length > 0 && first.length < fixture.length);
    await reader.cancel();
    const etag = partialResponse.headers.get("etag")!;
    const resumed = await call(paths(ready).file, 206, team, { headers: { Range: `bytes=${first.length}-`, "If-Range": etag } });
    assert.equal(resumed.headers.get("content-length"), String(fixture.length - first.length));
    assert.equal(resumed.headers.get("content-range"), `bytes ${first.length}-${fixture.length - 1}/${fixture.length}`);
    const joined = Buffer.concat([Buffer.from(first), Buffer.from(await resumed.arrayBuffer())]);
    assert.equal(createHash("sha256").update(joined).digest("hex"), sha256);
    const outOfRange = await call(paths(ready).file, 416, team, { headers: { Range: `bytes=${fixture.length}-` } });
    assert.equal(outOfRange.headers.get("content-range"), `bytes */${fixture.length}`);
    const changedETag = await call(paths(ready).file, 200, team, { headers: { Range: "bytes=10-20", "If-Range": '"different-etag"' } });
    assert.equal((await changedETag.arrayBuffer()).byteLength, fixture.length);

    const synthetic = await stage("test", Date.now() - 60_000);
    await revise(synthetic, "ready");
    assert.equal((await status(testTeam)).release?.id, synthetic.id);
    await call(paths(ready).file, 404, testTeam, { error: "NOT_FOUND" });
    await call(paths(synthetic).file, 404, team, { error: "NOT_FOUND" });
    const syntheticFile = await call(paths(synthetic).file, 206, testTeam, { headers: { Range: "bytes=-16" } });
    assert.deepEqual(Buffer.from(await syntheticFile.arrayBuffer()), fixture.subarray(-16));
    await call("/api/admin/test-account/reset", 200, organizer, { method: "POST" });
    await call(paths(synthetic).file, 200, testTeam, { method: "HEAD" });
    await call(paths(ready).file, 200, team, { method: "HEAD" });

    const key = datasetObjectKey(ready.id, ready.file);
    await withBindings(async (_db, bucket) => { await bucket.delete(key); });
    await call(paths(ready).file, 404, team, { error: "DATASET_FILE_MISSING" });
    await page.getByRole("button", { name: "Download Synthetic package.bin" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "The staged file is missing" })).toBeVisible();
    await withBindings(async (_db, bucket) => { await bucket.put(key, new Uint8Array(fixture.length), { customMetadata: { sha256 } }); });
    await call(paths(ready).file, 409, team, { error: "DATASET_FILE_MISMATCH" });
    await withBindings(async (_db, bucket) => { await bucket.put(key, new Uint8Array(fixture), { sha256, customMetadata: { sha256 } }); });
    await call(paths(ready).file, 200, team, { method: "HEAD" });

    await withBindings(async db => {
      await db.prepare('UPDATE "session" SET expiresAt = ? WHERE userId = ?').bind(new Date(0).toISOString(), incomplete.account!.id).run();
    });
    await page.getByRole("button", { name: "Refresh dataset status" }).click();
    await expect(page.getByText(/session expired or was revoked/i)).toBeVisible();
    const accountPath = `/api/admin/accounts/${incomplete.account!.id}`;
    await call(accountPath + "/status", 200, organizer, { method: "PATCH", data: { active: false } });
    await call(paths(ready).file, 401, incomplete, { error: "SESSION_EXPIRED" });
    await call(accountPath + "/status", 200, organizer, { method: "PATCH", data: { active: true } });
    const reset = await (await call(accountPath + "/reset-password", 200, organizer, { method: "POST" })).json() as TemporaryPasswordResponse;
    issued.set("demo-team-02", reset.temporaryPassword);
    secrets.add(reset.temporaryPassword);
    const recovered = await login("demo-team-02");
    assert.equal((await status(recovered)).state, "available");

    await restart();
    const afterRestart = await call(paths(ready).file, 200, team);
    assert.deepEqual(Buffer.from(await afterRestart.arrayBuffer()), fixture);
    await revise(ready, "suspended");
    await call(paths(ready).file, 403, team, { error: "DATASET_CLOSED" });
    assert.equal((await status(team)).state, "unavailable");
    await call(paths(synthetic).file, 200, testTeam, { method: "HEAD" });
    const entries = await withBindings(async (db) => (await db.prepare(`SELECT outcome FROM organizer_operation
      WHERE operation = 'dataset_release' AND target = ? ORDER BY id`).bind(ready.id).all<{ outcome: string }>()).results);
    assert.deepEqual(entries.map(({ outcome }) => outcome), ["ready", "suspended"]);
    const directory = await (await call("/api/admin/datasets", 200, organizer)).json() as OrganizerDatasets;
    assert.equal(directory.releases.length, 4);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Dataset flow failed.";
    throw new Error([...secrets].reduce((text, value) => text.replaceAll(value, "[redacted]"), message));
  } finally { await browser.close(); }
});
