import { readFileSync } from "node:fs";
import { deepStrictEqual, equal } from "node:assert/strict";
import { organizerApi, readPassword } from "./organizer-export";
import { boards, snapshot } from "../backend/results";

async function run() {
  const [, , environment, file, organizer] = process.argv;
  if (!["production","staging"].includes(environment) || !file || !organizer || !process.stdin.isTTY)
    throw Error("Use a private terminal with environment, draft file and organizer identifier.");
  const origin = environment === "production" ? "https://cdc2026-portal.cirp-lab.workers.dev" : "https://cdc2026-portal-staging.cirp-lab.workers.dev";
  const data = snapshot.parse(JSON.parse(readFileSync(file,"utf8")));
  const request = await organizerApi(origin,origin,organizer,await readPassword());
  try {
    const path = "/api/admin/results";
    if (await (await request(path)).json() === null) await request(path,"POST",{action:"import",data});
    const saved = await (await request(path)).json();
    equal(saved.state,"draft");
    equal(saved.version,data.version);
    deepStrictEqual(saved.boards,boards(data));
    console.log("Verified private draft of 12 scores. No publication requested.");
  } finally { await request("/api/auth/logout","POST"); }
}
run().catch(() => { console.error("Draft could not be verified. Check the file, organizer sign-in and dashboard state."); process.exitCode=1; });
