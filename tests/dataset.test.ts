import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSchedule, datasetManifest, datasetObjectKey } from "../backend/dataset-manifest";
import { datasetState, parseDatasetRange } from "../backend/datasets";

const timestamp = "2026-12-15T20:00:00.000Z";
const release = {
  id: "7c000000-0000-4000-8000-000000000001", title: "Synthetic dataset", description: null, audience: "competition" as const,
  state: "ready" as const, expectedFiles: 1, releaseAt: timestamp, revision: 3,
};
const at = Date.parse(timestamp);

test("dataset release requires readiness, a valid schedule and the inclusive server clock boundary", () => {
  assert.equal(datasetState(null, at, true), "pending");
  assert.equal(datasetState(release, at - 1000, true), "scheduled");
  assert.equal(datasetState(release, at, true), "available");
  assert.equal(datasetState(release, at + 1000, true), "available");
  assert.equal(datasetState({ ...release, state: "draft" }, at + 1000, true), "pending");
  assert.equal(datasetState({ ...release, state: "suspended" }, at + 1000, true), "unavailable");
  assert.equal(datasetState({ ...release, releaseAt: "2026-02-30T20:00:00.000Z" }, at, true), "unavailable");
  assert.equal(datasetState(release, at, false), "unavailable");
});

test("production competition floor and exact initial preflight leave synthetic scheduling independent", () => {
  const early = { ...release, releaseAt: new Date(at - 1).toISOString() };
  const delayed = { ...release, releaseAt: new Date(at + 1).toISOString() };
  assert.throws(() => checkSchedule(early, early.releaseAt));
  assert.throws(() => checkSchedule(delayed));
  checkSchedule(release);
  checkSchedule(delayed, delayed.releaseAt);
  checkSchedule({ ...early, audience: "test" });
  assert.equal(datasetState(early, at, true, true), "unavailable");
  assert.equal(datasetState({ ...early, audience: "test" }, at, true, true), "available");
  assert.equal(datasetState(early, at, true, false), "available");
  assert.equal(datasetState(release, at - 1, true, true), "scheduled");
  assert.equal(datasetState(release, at, true, true), "available");
  assert.equal(datasetState(release, at + 1, true, true), "available");
  assert.equal(datasetState(delayed, at, true, true), "scheduled");
});

test("single byte ranges handle open ends, suffixes, invalid requests and exact lengths", () => {
  assert.deepEqual(parseDatasetRange("bytes=1-4", 10), { offset: 1, length: 4 });
  assert.deepEqual(parseDatasetRange("bytes=2-", 10), { offset: 2, length: 8 });
  assert.deepEqual(parseDatasetRange("bytes=-2", 10), { offset: 8, length: 2 });
  assert.deepEqual(parseDatasetRange("bytes=8-99", 10), { offset: 8, length: 2 });
  for (const range of ["bytes=0-1,4-5", "bytes=10-", "bytes=-0", "items=0-1", "bytes=4-2"]) {
    assert.equal(parseDatasetRange(range, 10), null);
  }
  assert.equal(parseDatasetRange(null, 10), undefined);
});

test("the operator manifest validates checksums, canonical filenames and complete inventories", () => {
  const file = { id: "7c000000-0000-4000-8000-000000000002", filename: "Synthetic package.zip",
    mediaType: "application/zip", byteLength: 100, etag: "a".repeat(32) + "-2", sha256: "b".repeat(64) };
  const input = { id: release.id, audience: release.audience, title: release.title, description: null,
    expectedFiles: 1, releaseAt: "2026-12-15T20:00:00Z", files: [file] };
  assert.equal(datasetManifest.parse(input).releaseAt, timestamp);
  assert.match(datasetObjectKey(input.id, file.id), /^datasets\//);
  assert.equal(datasetManifest.safeParse({ ...input, expectedFiles: 2 }).success, false);
  assert.equal(datasetManifest.safeParse({ ...input, files: [{ ...file, filename: "../private.zip" }] }).success, false);
  assert.equal(datasetManifest.safeParse({ ...input, files: [{ ...file, sha256: "incomplete" }] }).success, false);
});
