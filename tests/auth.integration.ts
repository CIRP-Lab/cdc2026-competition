import assert from "node:assert/strict";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import type { D1Database } from "@cloudflare/workers-types";
import { chromium, expect } from "@playwright/test";
import { getPlatformProxy, unstable_dev, type Unstable_DevWorker } from "wrangler";
import type { AccountListResponse, AccountResponse, AuthErrorCode, AuthErrorResponse,
  TemporaryPasswordResponse } from "../src/services/auth/contracts";
import { provisionLocalAccounts } from "../backend/provision";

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

test("local Wrangler, D1 and the existing Next portal support provisioned credentials", { timeout: 240_000 }, async (t) => {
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
  async function dbAction<T>(action: (db: D1Database) => Promise<T>) {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: config, envFiles: [envFile], persist: { path: join(state, "v3") }, remoteBindings: false,
    });
    try { return await action(proxy.env.DB); }
    finally { await proxy.dispose(); }
  }
  async function restart(originValue = origin, local = "true") {
    if (worker) await worker.stop();
    worker = await unstable_dev("backend/index.ts", {
      config, envFiles: [envFile], ip: "127.0.0.1", port: 0, local: true, persist: true, persistTo: state,
      vars: { AUTH_ORIGIN: originValue, AUTH_LOCAL: local, AUTH_SECRET: secret },
      logLevel: "none", inspect: false,
      experimental: { forceLocal: true, disableDevRegistry: true, disableExperimentalWarning: true, watch: false },
    });
  }

  const issued = new Map<string, string>();
  async function call<T>(path: string, options: {
    client?: Client; method?: "POST" | "PATCH"; data?: unknown; origin?: string; status?: number;
  } = {}) {
    assert.ok(worker);
    const headers = new Headers();
    if (options.method) headers.set("Origin", options.origin ?? origin);
    if (options.data !== undefined) headers.set("Content-Type", "application/json");
    if (options.client?.cookie) headers.set("Cookie", options.client.cookie);
    const response = await fetch(`http://127.0.0.1:${worker.port}${path}`, {
      headers, method: options.method ?? "GET",
      ...(options.data === undefined ? {} : { body: JSON.stringify(options.data) }),
      signal: AbortSignal.timeout(15_000),
    });
    const result = await response.json() as T;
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
    return { result, cookies };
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

  await restart();
  assert.equal((await call<AccountResponse>("/api/me", { client: team })).result.account.id, first.result.account.id);
  const organizer: Client = {};
  await login("demo-organizer", credential("demo-organizer"), organizer);
  await denied(unauthorized, "PASSWORD_CHANGE_REQUIRED", 403, { client: organizer });
  const organizerPassword = newPassword();
  await change(organizer, credential("demo-organizer"), organizerPassword);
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
  const testLogin = await login("demo-test", testReset.result.temporaryPassword, {});
  assert.equal(testLogin.result.account.team?.eligibility, "test");
  assert.equal(testLogin.result.account.mustChangePassword, true);
  assert.equal((await call<AccountResponse>("/api/me", { client: organizer })).result.account.role, "organizer");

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

  await t.test("browser login, required change, refresh, and logout through the same-origin proxy", async () => {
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
      await expect(page).toHaveURL(`${origin}/dashboard`);
      await page.reload();
      await expect(page.getByRole("heading", { name: "Team dashboard" })).toBeVisible();
      assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
      await expect(page.getByText("Competition submissions are unavailable.")).toBeVisible();
      await page.goto(`${origin}/admin/accounts`);
      await expect(page.getByText("Organizer access is required.")).toBeVisible();
      await page.getByRole("button", { name: "Sign out" }).click();
      await expect(page).toHaveURL(`${origin}/login`);

      await page.getByLabel("Account identifier").fill("demo-organizer");
      await page.getByLabel("Password", { exact: true }).fill(organizerPassword);
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page).toHaveURL(`${origin}/admin`);
      await page.getByRole("link", { name: "Account management" }).click();
      await expect(page).toHaveURL(`${origin}/admin/accounts`);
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
  const secure = await login("demo-test", testReset.result.temporaryPassword, {}, secureOrigin);
  assert.ok(secure.cookies.some((cookie) => cookie.startsWith("__Secure-cdc_auth.session_token=")
    && /;\s*Secure(?:;|$)/i.test(cookie) && /HttpOnly/i.test(cookie) && /SameSite=Lax/i.test(cookie)
    && /Path=\//i.test(cookie) && !/;\s*Domain=/i.test(cookie)));
});
