import { execFile } from "node:child_process";
import { chmod, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { hostedProvisioningPlan, organizerRecoveryPlan, provisioningInventory } from "../backend/hosted-provisioning";

const execute = promisify(execFile);
async function run() {
  const [stage, output, mode = "all", expectedId, ...extra] = process.argv.slice(2);
  if (!["all", "bootstrap", "recover"].includes(mode) || extra.length || (mode === "recover" ? !expectedId : expectedId !== undefined)) throw new Error();
  if ((stage !== "production" && stage !== "staging") || !output) throw new Error("Supply staging or production and an unused private output path.");
  const configPath = `backend/wrangler.portal-${stage}.json`;
  const settings = JSON.parse(await readFile(configPath, "utf8"));
  const suffix = stage === "staging" ? "-staging" : "";
  if (settings.name !== `cdc2026-portal${suffix}` || settings.vars?.PORTAL_ENV !== stage || settings.vars?.AUTH_LOCAL !== "false"
    || settings.d1_databases?.[0]?.binding !== "DB" || settings.d1_databases[0].database_name !== `cdc2026-db${suffix}`) {
    throw new Error("Check the hosted configuration and selected environment.");
  }
  const root = await realpath(".");
  const parent = await realpath(dirname(resolve(output)));
  const inside = relative(root, parent);
  if (!inside || (!inside.startsWith(".." + sep) && inside !== "..")) throw new Error("Save output outside the repository.");

  const filename = join(parent, resolve(output).split(sep).at(-1)!);
  const args = ["node_modules/wrangler/bin/wrangler.js", "d1", "execute", "DB", "--config", configPath, "--remote", "--json"];
  const wrangler = (...options: string[]) => execute(process.execPath, [...args, ...options],
    { timeout: 90_000, env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
  async function inventory() {
    const { stdout } = await wrangler("--command", provisioningInventory);
    const [result] = JSON.parse(stdout);
    if (!result?.success || !Array.isArray(result.results)) throw new Error("Could not verify the account inventory.");
    return result.results;
  }
  const before = await inventory();
  const plan = mode === "recover" ? await organizerRecoveryPlan(stage, before, expectedId)
    : await hostedProvisioningPlan(stage, before, mode === "bootstrap");
  if (!plan.credentials.length) { console.log("Selected hosted accounts exist. Their credentials are unchanged."); return; }
  const staging = await mkdtemp(join(tmpdir(), "cdc-provision-"));
  try {
    const file = join(staging, "seed.sql");
    await writeFile(file, plan.sql, { flag: "wx", mode: 0o600 });
    await writeFile(filename, JSON.stringify(plan.credentials, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    await chmod(filename, 0o600);
    try {
      await wrangler("--file", file, "--yes");
      const current = await inventory();
      if ("nextVersion" in plan && !current.some((row: { accountId: string; version: number; rotate: number }) =>
        row.accountId === expectedId && row.version === plan.nextVersion && row.rotate === 1)) throw new Error();
      const after = new Map(current.map((row: { identifier: string; accountId: string }) => [row.identifier, row.accountId]));
      if (!plan.credentials.every(({ identifier, accountId }) => after.get(identifier) === accountId)) throw new Error();
    } catch {
      process.exitCode = 1;
      console.error("Provisioning outcome could not be confirmed. Retain the private credential file. Verify the account IDs before distributing any keys.");
      return;
    }
    console.log(`Provisioned ${plan.credentials.length} accounts. Distribute the temporary keys from the private operator file.`);
  } finally { await rm(staging, { recursive: true, force: true }); }
}
void run().catch(() => { process.exitCode = 1; console.error("Provisioning stopped. Verify the hosted configuration and choose a new private output filename."); });
