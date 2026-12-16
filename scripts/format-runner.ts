import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { checksPath, feedback, sampleLimit } from "../src/services/submissions/checks";
import { operatorOrigin, organizerApi, readPassword } from "./organizer-export";

const jobSchema = z.strictObject({
  id: z.uuid(), lease: z.uuid(), task: z.enum(["prediction", "tracking", "detection"]),
  bytes: z.number().int().positive().max(sampleLimit), sha256: z.string().regex(/^[a-f0-9]{64}$/),
});
export function validateSample(task: string, data: Buffer) {
  const { CDC_PYTHON, CDC_BRIDGE, CDC_SOURCE, CDC_DATASET, CDC_SPLIT, CDC_STRIDE } = process.env;
  if (!CDC_PYTHON || !CDC_BRIDGE || !CDC_SOURCE) return "unavailable";
  const run = spawnSync(CDC_PYTHON, ["-I", "-B", resolve("scripts/check_sample.py"), task], {
    input: data, timeout: 220000, killSignal: "SIGKILL", maxBuffer: 4096,
    env: { NODE_ENV: "production", CDC_BRIDGE, CDC_SOURCE, CDC_DATASET, CDC_SPLIT, CDC_STRIDE },
  });
  const code = run.stdout?.toString().trim();
  return run.status === 0 && code && Object.hasOwn(feedback,code) ? code : "unavailable";
}

export async function processNext(request: Awaited<ReturnType<typeof organizerApi>>) {
  const response = await request(checksPath + "/claim", "POST", {});
  const meta = response.headers.get("X-Job");
  if (!meta) {
    if (await response.json() !== null) throw new Error();
    return false;
  }
  const job = jobSchema.parse(JSON.parse(meta));
  const data = Buffer.from(await response.arrayBuffer());
  const result = data.length === job.bytes && createHash("sha256").update(data).digest("hex") === job.sha256
    ? validateSample(job.task, data) : "unavailable";
  await request(checksPath + "/result","POST",{ id: job.id, lease: job.lease, result });
  console.log(job.task, result);
  return true;
}

async function main() {
  const origin = operatorOrigin(process.argv[2]), identifier = process.argv[3];
  if (!identifier || !process.env.CDC_PYTHON || !process.env.CDC_BRIDGE || !process.env.CDC_SOURCE) throw new Error();
  const request = await organizerApi(origin,operatorOrigin(process.argv[4] ?? origin),identifier,await readPassword());
  let stop = false;
  process.once("SIGINT", () => { stop = true; });
  process.once("SIGTERM", () => { stop = true; });
  console.log("Runner active. Stop with Ctrl-C.");
  try {
    // Bound unattended organizer activity even if polling refreshes the session.
    const until = Date.now() + 25 * 60000;
    while (!stop && Date.now() < until) {
      if (!await processNext(request)) await delay(5000);
    }
  } finally { await request("/api/auth/logout","POST").catch(() => {}); }
}
if (process.argv[1]?.endsWith("/format-runner.ts")) void main().catch(() => {
  console.error("Runner stopped. Check configuration, organizer access and connection. Interrupted checks can be reclaimed after five minutes.");
  process.exitCode = 1;
});
