import { writeFile } from "node:fs/promises";

const [stage, account, database, origin, datasetBucket] = process.argv.slice(2);
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
if (stage !== "production" && stage !== "staging") throw new Error("Choose production or staging.");
if (!/^[0-9a-f]{32}$/.test(account ?? "") || !uuid.test(database ?? "")) throw new Error("Supply the Cloudflare account ID and D1 UUID.");

const suffix = stage === "staging" ? "-staging" : "";
const name = `cdc2026-portal${suffix}`;
if (!new RegExp(`^https://${name}\\.[a-z0-9-]+\\.workers\\.dev$`).test(origin ?? "")) {
  throw new Error(`Supply the verified https://${name}.<account-subdomain>.workers.dev origin.`);
}
const bucket = `cdc2026-private-storage${suffix}`;
if (datasetBucket && datasetBucket !== `cdc2026-datasets${suffix}`) {
  throw new Error(`The optional private dataset binding must be cdc2026-datasets${suffix}.`);
}
const config = {
  $schema: "../node_modules/wrangler/config-schema.json",
  name,
  account_id: account,
  main: "index.ts",
  compatibility_date: "2026-08-01",
  compatibility_flags: ["nodejs_compat"],
  workers_dev: true,
  preview_urls: false,
  send_metrics: false,
  assets: {
    directory: "../portal-out", run_worker_first: ["/api", "/api/*"],
    html_handling: "force-trailing-slash", not_found_handling: "404-page",
  },
  vars: { AUTH_ORIGIN: origin, AUTH_LOCAL: "false", PORTAL_ENV: stage, PHOTO_MAX_BYTES: "5242880", PHOTO_RETENTION_SECONDS: "0" },
  d1_databases: [{ binding: "DB", database_name: `cdc2026-db${suffix}`, database_id: database, migrations_dir: "migrations" }],
  r2_buckets: [{ binding: "PHOTOS", bucket_name: bucket }, { binding: "SUBMISSIONS", bucket_name: bucket },
    ...(datasetBucket ? [{ binding: "DATASETS", bucket_name: datasetBucket }] : [])],
};
const path = `backend/wrangler.portal-${stage}.json`;
async function write() {
  await writeFile(path, JSON.stringify(config, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  console.log(`Wrote ${path}. Confirm the account, D1 UUID, and bucket before executing remote commands.`);
}
void write().catch(() => { console.error("Configuration already exists or could not be written."); process.exitCode = 1; });
