import { createHash, randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { lstat, mkdir, mkdtemp, realpath, rename, rm, rmdir, writeFile } from "node:fs/promises";
import { dirname, join, parse, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { createInterface } from "node:readline/promises";
import { Readable, Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { AccountResponse, AuthErrorResponse } from "../src/services/auth/contracts";
import {
  competitionTasks, maxExportBatches, organizerSubmissionApi as apiPath, submissionId,
  type ManifestFile, type OrganizerSubmissionList, type PreparedExport,
} from "../src/services/submissions/organizer-contracts";

type GetFile = (path: string) => Promise<Response>;
const safeFilename = /^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._()-]{0,159}$/u;

function manifestFiles(job: PreparedExport) {
  const { manifest, id } = job;
  if (!submissionId.test(id) || manifest.version !== 1 || manifest.exportId !== id || !manifest.batches.length
    || manifest.batches.length > maxExportBatches || manifest.selectedReceiptIds.length !== manifest.batches.length
    || new Set(manifest.selectedReceiptIds).size !== manifest.batches.length) throw new Error("Invalid export manifest.");
  const destinations = new Set<string>();
  return manifest.batches.flatMap((batch, index) => {
    if (![batch.teamId, batch.batchId, batch.receiptId].every((id) => submissionId.test(id)) || !competitionTasks.includes(batch.task)
      || batch.receiptId !== manifest.selectedReceiptIds[index] || batch.files.length !== batch.fileCount || !batch.files.length
      || batch.files.reduce((total, file) => total + file.byteLength, 0) !== batch.totalBytes) throw new Error("Invalid batch metadata.");
    return batch.files.map((file) => {
      if (!submissionId.test(file.fileId) || !safeFilename.test(file.originalFilename) || !Number.isSafeInteger(file.byteLength)
        || file.byteLength < 1 || !/^[0-9a-f]{64}$/.test(file.sha256)) throw new Error("Unsafe file metadata in export.");
      const segments = [batch.teamId, batch.task, batch.batchId, file.originalFilename];
      const expected = segments.join("/");
      if (expected !== file.relativePath) throw new Error("Unsafe relative path in export.");
      const key = expected.normalize("NFC").toLowerCase();
      if (destinations.has(key)) throw new Error(`Export filename collision at ${expected}.`);
      destinations.add(key);
      return { file, segments, url: `${apiPath}/${batch.batchId}/files/${file.fileId}` };
    });
  });
}

async function outputDirectory(parent: string) {
  const directory = await realpath(parent);
  for (let current = directory; ; current = dirname(current)) {
    const git = await lstat(join(current, ".git")).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
      return null;
    });
    if (git) throw new Error("Choose an output directory outside any Git checkout.");
    if (current === parse(current).root) break;
  }
  return directory;
}

async function writeVerifiedFile(response: Response, file: ManifestFile, filename: string) {
  if (!response.ok || !response.body || response.headers.get("x-content-sha256") !== file.sha256) {
    await response.body?.cancel().catch(() => {});
    throw new Error("Download response is missing the expected file integrity metadata.");
  }
  const disposition = response.headers.get("content-disposition")?.match(/^attachment; filename\*=UTF-8''(.+)$/);
  if (!disposition || decodeURIComponent(disposition[1]) !== file.originalFilename) {
    await response.body.cancel().catch(() => {});
    throw new Error("Download response filename differs from the manifest.");
  }
  const hash = createHash("sha256");
  let size = 0;
  const reader = response.body.getReader();
  async function* verified() {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > file.byteLength) throw new Error("Downloaded file exceeds its manifest size.");
        hash.update(value);
        yield value;
      }
      if (size !== file.byteLength || hash.digest("hex") !== file.sha256) throw new Error("Downloaded size or SHA-256 differs from the manifest.");
    } finally {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  }
  await pipeline(Readable.from(verified()), createWriteStream(filename, { flags: "wx", mode: 0o600 }));
}

export async function exportToDirectory(
  job: PreparedExport, parent: string, get: GetFile, progress: (message: string) => void = () => {},
) {
  const files = manifestFiles(job);
  const directory = await outputDirectory(parent);
  const target = join(directory, `cdc-export-${job.id}`);
  const destination = join(target, "bundle");
  await mkdir(target, { mode: 0o700 }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "EEXIST") throw new Error("This export directory already exists. Choose a different output parent.");
    throw error;
  });
  let staging: string | undefined;
  try {
    staging = await mkdtemp(join(directory, ".cdc-export-partial-"));
    let completed = 0;
    for (const { file, segments, url } of files) {
      const filename = join(staging, ...segments);
      await mkdir(dirname(filename), { recursive: true, mode: 0o700 });
      try { await writeVerifiedFile(await get(url), file, filename); }
      catch (error) {
        const detail = error instanceof Error ? error.message : "Transfer failed.";
        throw new Error(`Could not retrieve ${file.relativePath}. ${detail}`);
      }
      progress(`Verified ${++completed}/${files.length} · ${file.relativePath}`);
    }
    const manifest = { ...job.manifest, exportedAt: new Date().toISOString() };
    await writeFile(join(staging, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    await rename(staging, destination);
    return destination;
  } catch (error) {
    if (staging) await rm(staging, { recursive: true, force: true }).catch(() => {});
    await rmdir(target).catch(() => {});
    throw error;
  }
}

export function operatorOrigin(value: string) {
  if (["https://cdc2026-portal-staging.cirp-lab.workers.dev", "https://cdc2026-portal.cirp-lab.workers.dev"].includes(value)) return value;
  const url = new URL(value);
  if (url.origin !== value || url.protocol !== "http:" || url.hostname !== "127.0.0.1") {
    throw new Error("Use the exact HTTP origin of a numeric loopback server, for example http://127.0.0.1:3000.");
  }
  return url.origin;
}

export async function organizerApi(origin: string, authOrigin: string, identifier: string, password: string) {
  let cookie: string | undefined;
  async function request(path: string, method = "GET", data?: unknown) {
    const url = new URL(path, origin);
    if (url.origin !== origin || !url.pathname.startsWith("/api/")) throw new Error("Invalid local API path.");
    const response = await fetch(url, {
      method, redirect: "error", signal: AbortSignal.timeout(90_000),
      headers: {
        ...(cookie ? { Cookie: cookie } : {}), ...(method !== "GET" ? { Origin: authOrigin } : {}),
        ...(data !== undefined ? { "Content-Type": "application/json" } : {}),
      }, body: data === undefined ? undefined : JSON.stringify(data),
    });
    for (const value of response.headers.getSetCookie()) {
      if (/^(?:__Secure-)?cdc_auth\.session_token=/.test(value)) cookie = value.split(";")[0];
    }
    if (!response.ok) {
      const failure = await response.json().catch(() => null) as AuthErrorResponse | null;
      throw new Error(failure?.error?.message ?? `Local API returned HTTP ${response.status}.`);
    }
    return response;
  }
  const login = await request("/api/auth/login", "POST", { identifier, password });
  const { account } = await login.json() as AccountResponse;
  if (!cookie || account?.role !== "organizer" || account.mustChangePassword) {
    await request("/api/auth/logout", "POST").catch(() => {});
    throw new Error("Sign in with an organizer account that has completed the required password change.");
  }
  return request;
}

export async function readPassword() {
  const terminal = Boolean(process.stdin.isTTY);
  const quiet = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const input = createInterface({ input: process.stdin, output: terminal ? quiet : undefined, terminal, historySize: 0 });
  if (terminal) process.stderr.write("Organizer password: ");
  try {
    const password = await input.question("");
    if (!password) throw new Error("An organizer password is required.");
    return password;
  } finally {
    input.close();
    if (terminal) process.stderr.write("\n");
  }
}

async function main() {
  const { values } = parseArgs({ options: {
    origin: { type: "string", default: "http://127.0.0.1:3000" },
    "auth-origin": { type: "string" }, organizer: { type: "string", default: "demo-organizer" },
    list: { type: "boolean" }, team: { type: "string" }, task: { type: "string" },
    batch: { type: "string", multiple: true }, "export-id": { type: "string" },
    out: { type: "string" }, "include-test": { type: "boolean" }, help: { type: "boolean" },
  } });
  if (values.help) {
    console.log(`Usage:
  npm run organizer:export -- --list [--team TEAM_ID] [--task detection|tracking|prediction]
  npm run organizer:export -- --batch BATCH_ID [--batch BATCH_ID] --out OUTPUT_DIRECTORY
  npm run organizer:export -- --export-id EXPORT_ID --out OUTPUT_DIRECTORY
Options: --organizer ID, --origin URL, --auth-origin URL, --include-test
The output directory must already exist outside a Git checkout. Passwords are read from the terminal or stdin.`);
    return;
  }
  if (Number(Boolean(values.list)) + Number(Boolean(values.batch?.length)) + Number(Boolean(values["export-id"])) !== 1) {
    throw new Error("Choose exactly one of --list, --batch, and --export-id.");
  }
  if (!values.list && !values.out) throw new Error("Supply an existing output directory with --out.");
  if (!values.list && (values.team || values.task)) throw new Error("Use --team and --task with --list, then select explicit batch IDs.");
  if (values["export-id"] && !submissionId.test(values["export-id"])) throw new Error("Invalid export ID.");
  const origin = operatorOrigin(values.origin!);
  const authOrigin = operatorOrigin(values["auth-origin"] ?? origin);
  if (origin.startsWith("https:") && (authOrigin !== origin || !values.organizer || values.organizer === "demo-organizer" && !origin.includes("-staging."))) throw new Error("Confirm the hosted organizer and matching origin.");
  const request = await organizerApi(origin, authOrigin, values.organizer!, await readPassword());
  try {
    if (values.list) {
      const scopes = values["include-test"] ? ["competition", "test"] : ["competition"];
      for (const eligibility of scopes) {
        const filters = new URLSearchParams({ eligibility });
        if (values.team) filters.set("team", values.team);
        if (values.task) filters.set("task", values.task);
        do {
          const response = await request(`${apiPath}?${filters}`);
          const list = await response.json() as OrganizerSubmissionList;
          for (const row of list.submissions) console.log([row.id, row.teamId, row.teamName, row.task, row.receiptId, row.finalizedAt].join("\t"));
          if (!list.next) break;
          filters.set("before", list.next);
        } while (true);
      }
      return;
    }
    const response = values["export-id"] ? await request(`${apiPath}/export/${values["export-id"]}`)
      : await request(`${apiPath}/export`, "POST", { exportId: randomUUID(), batchIds: values.batch, includeTest: !!values["include-test"] });
    const job = await response.json() as PreparedExport;
    console.log(`Export ${job.id} · ${job.manifest.batches.length} selected batches`);
    let target: string;
    try { target = await exportToDirectory(job, values.out!, request, (message) => console.log(message)); }
    catch (error) {
      await request(`${apiPath}/export/${job.id}`, "PATCH", { outcome: "failed" }).catch(() => {});
      throw error;
    }
    try { await request(`${apiPath}/export/${job.id}`, "PATCH", { outcome: "completed" }); }
    catch { throw new Error(`Verified export saved at ${target}. The server could not record completion.`); }
    console.log(`Verified export saved at ${target}`);
  } finally {
    await request("/api/auth/logout", "POST").catch(() => {});
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === pathToFileURL(fileURLToPath(import.meta.url)).href) {
  void main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Export failed.");
    process.exitCode = 1;
  });
}
