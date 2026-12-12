import { createHash, randomUUID } from "node:crypto";
import { readFile, realpath, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { getPlatformProxy } from "wrangler";
import { checkSchedule, datasetFileManifest, datasetManifest, datasetMetadata, datasetObjectKey, type DatasetManifest } from "../backend/dataset-manifest";

const releaseInsert = `INSERT INTO dataset_release (id, audience, title, description, release_at, expected_files, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
const fileInsert = `INSERT INTO dataset_file (id, release_id, filename, media_type, byte_length, etag, sha256)
  VALUES (?, ?, ?, ?, ?, ?, ?)`;

function releaseParams(manifest: DatasetManifest) {
  const now = new Date().toISOString();
  return [manifest.id, manifest.audience, manifest.title, manifest.description, manifest.releaseAt, manifest.expectedFiles, now, now];
}

function fileParams(releaseId: string, file: DatasetManifest["files"][number]) {
  return [file.id, releaseId, file.filename, file.mediaType, file.byteLength, file.etag, file.sha256];
}

async function stageLocal(args: string[]) {
  const { values, positionals } = parseArgs({
    args, allowPositionals: true,
    options: { "persist-to": { type: "string" }, title: { type: "string" }, "release-at": { type: "string" }, audience: { type: "string" }, description: { type: "string" } },
  });
  const release = datasetMetadata.parse({
    id: randomUUID(), audience: values.audience, title: values.title, description: values.description ?? null,
    releaseAt: values["release-at"], expectedFiles: positionals.length,
  });
  const proxy = await getPlatformProxy<{ DB: D1Database; DATASETS: R2Bucket }>({
    configPath: "backend/wrangler.jsonc", persist: { path: resolve(values["persist-to"] ?? ".wrangler/state", "v3") }, remoteBindings: false,
  });
  const { DB: db, DATASETS: bucket } = proxy.env;
  const uploaded: string[] = [];
  try {
    const files: DatasetManifest["files"] = [];
    for (const path of positionals) {
      const maxFixtureBytes = 16 * 1024 ** 2;
      const info = await stat(path);
      if (!info.isFile() || info.size === 0 || info.size > maxFixtureBytes) throw new Error("Use a nonempty local synthetic fixture up to 16 MiB.");
      const bytes = await readFile(path);
      if (bytes.length !== info.size || bytes.length > maxFixtureBytes) throw new Error("The local fixture changed while being read.");
      const metadata = datasetFileManifest.omit({ etag: true }).parse({
        id: randomUUID(), filename: basename(path), mediaType: "application/octet-stream", byteLength: bytes.length,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      });
      const key = datasetObjectKey(release.id, metadata.id);
      uploaded.push(key);
      const object = await bucket.put(key, new Uint8Array(bytes), {
        onlyIf: { etagDoesNotMatch: "*" },
        sha256: metadata.sha256, customMetadata: { sha256: metadata.sha256 },
        httpMetadata: { contentType: metadata.mediaType },
      });
      if (!object) throw new Error("The fixture could not be stored.");
      files.push({ ...metadata, etag: object.etag });
    }
    const manifest = datasetManifest.parse({ ...release, files });
    await db.batch([
      db.prepare(releaseInsert).bind(...releaseParams(manifest)),
      ...files.map((file) => db.prepare(fileInsert).bind(...fileParams(manifest.id, file))),
    ]);
    console.log(`Staged local draft ${manifest.id} with ${files.length} synthetic files. Verify and approve it in the organizer portal.`);
  } catch (error) {
    if (uploaded.length) {
      const absent = await db.prepare("SELECT COUNT(*) AS count FROM dataset_release WHERE id = ?").bind(release.id)
        .first<number>("count").then((count) => count === 0, () => false);
      if (absent) await bucket.delete(uploaded).catch(() => {});
    }
    throw error;
  } finally { await proxy.dispose(); }
}

async function writePrivateSql(input: string | undefined, output: string | undefined) {
  if (!input || !output) throw new Error("Supply a private manifest and a new private SQL filename.");
  const repo = await realpath(".");
  async function outside(path: string, directory: boolean) {
    const absolute = await realpath(directory ? dirname(resolve(path)) : path);
    const location = relative(repo, absolute);
    if (!location || (location !== ".." && !location.startsWith(`..${sep}`))) {
      throw new Error("Keep the manifest and generated SQL outside this Git checkout.");
    }
    return absolute;
  }
  const manifestPath = await outside(input, false);
  const outputDirectory = await outside(output, true);
  const manifest = datasetManifest.parse(JSON.parse(await readFile(manifestPath, "utf8")));
  const [, , , , , option, date, ...extra] = process.argv;
  if (extra.length || (option && option !== "--staging" && option !== "--authorized-delay")
    || (option === "--authorized-delay" ? !date : date !== undefined)) throw new Error("Invalid schedule option");
  if (option !== "--staging") checkSchedule(manifest, date);
  function statement(sql: string, values: (string | number | null)[]) {
    let index = 0;
    return sql.replaceAll("?", () => {
      const value = values[index++];
      if (value === null) return "NULL";
      return typeof value === "number" ? String(value) : `'${value.replaceAll("'", "''")}'`;
    }) + ";\n";
  }
  const sql = statement(releaseInsert, releaseParams(manifest))
    + manifest.files.map((file) => statement(fileInsert, fileParams(manifest.id, file))).join("");
  await writeFile(join(outputDirectory, basename(output)), sql, { flag: "wx", mode: 0o600 });
  console.log("Wrote a private SQL file for a draft release. No remote resources were accessed.");
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (command === "local") await stageLocal(args);
  else if (command === "sql") await writePrivateSql(args[0], args[1]);
  else {
    console.log("Usage: npm run dataset:stage -- local --title TITLE --audience competition|test --release-at UTC [--description TEXT] [--persist-to LOCAL_STATE] -- SYNTHETIC_FILES...");
    console.log("       npm run dataset:stage -- sql PRIVATE_MANIFEST PRIVATE_OUTPUT_SQL [--staging | --authorized-delay ISO_UTC_WITH_MILLISECONDS]");
    process.exitCode = 1;
  }
}
void main().catch(() => {
  console.error("Dataset staging stopped. Verify the inventory, parameters, storage, migrations, and private output path.");
  process.exitCode = 1;
});
