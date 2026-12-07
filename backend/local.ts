import { randomBytes } from "node:crypto";
import { mkdir, open, unlink, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { getPlatformProxy } from "wrangler";
import type { WorkerEnv } from "./auth";
import { provisionLocalAccounts } from "./provision";

async function setup() {
  try {
    await writeFile("backend/.dev.vars", `AUTH_SECRET=${randomBytes(32).toString("base64url")}\n`, { flag: "wx", mode: 0o600 });
    console.log("Created the local Worker secret file.");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    console.log("Kept the existing local Worker secret file.");
  }
}

async function provision(output: string | undefined) {
  if (!output || basename(output) !== output || !/^[a-zA-Z0-9_-]+\.json$/.test(output)) {
    throw new Error("Pass a new credential filename, for example phase2b-accounts.json.");
  }
  await mkdir(".local-auth", { recursive: true, mode: 0o700 });
  const filename = resolve(".local-auth", output);
  const proxy = await getPlatformProxy<WorkerEnv>({
    configPath: "backend/wrangler.jsonc",
    persist: { path: resolve(".wrangler/state/v3") },
    remoteBindings: false,
  });
  let created = false;
  let committed = false;
  try {
    const count = await provisionLocalAccounts(proxy.env.DB, async (issued) => {
      const file = await open(filename, "wx", 0o600);
      created = true;
      try {
        await file.writeFile(JSON.stringify(issued, null, 2) + "\n");
        await file.sync();
      } finally {
        await file.close();
      }
    });
    committed = true;
    console.log(count ? `Provisioned ${count} local accounts. Temporary credentials are in .local-auth/${output}.`
      : "All six local accounts already exist. No credentials were changed or written.");
  } catch (error) {
    if (created && !committed) await unlink(filename);
    throw error;
  } finally {
    await proxy.dispose();
  }
}

main().catch(() => {
  console.error("Local setup failed. Check that migrations are applied and the credential filename is new.");
  process.exitCode = 1;
});

async function main() {
  if (process.argv[2] === "setup") await setup();
  else if (process.argv[2] === "provision") await provision(process.argv[3]);
  else throw new Error("Unrecognized local setup operation.");
}
