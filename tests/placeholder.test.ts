import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { tasks } from "../src/content/competition";
import { gallery } from "../src/content/gallery";
import { leaderboards } from "../src/content/leaderboard";
import { placeholderRegistry, placeholders } from "../src/content/placeholders";
import { resources } from "../src/content/resources";
import { getImageAsset } from "../src/lib/data/assets";
import type { PlaceholderId, PlaceholderRecord } from "../src/types/placeholders";

test("registry records have unique IDs, replacement metadata, and cleared media provenance", () => {
  const entries: readonly [string, PlaceholderRecord][] = Object.entries(placeholders);
  assert.equal(new Set(entries.map(([, record]) => record.id)).size, entries.length);

  for (const [key, record] of entries) {
    assert.equal(record.id, key);
    assert.match(key, /^PH-(?:[A-Z0-9]+-)+\d{3}$/);
    assert.ok(record.description && record.replaceWith && record.usedBy.length, key);

    if ((record.kind === "image" || record.kind === "logo") && record.currentValue) {
      assert.ok(record.source && record.license, `${key} is missing media provenance`);
      assert.ok(record.currentValue.alt && record.currentValue.credit, `${key} is missing image metadata`);
      assert.ok(record.currentValue.width > 0 && record.currentValue.height > 0, `${key} has invalid dimensions`);
      assert.match(record.currentValue.src, /^\/assets\/[\w.-]+(?:\/[\w.-]+)*$/);
      assert.ok(!record.currentValue.src.split("/").some((part) => part === "." || part === ".."), key);

      if (record.status === "verified" || record.status === "replaced") {
        assert.ok(existsSync(path.join("public", record.currentValue.src)), `${key} is missing approved media`);
      }
    }
  }
});

test("content references and source markers cover the registry", () => {
  const markers = new Set<PlaceholderId>();
  for (const file of readdirSync("src", { encoding: "utf8", recursive: true })) {
    if (!/\.tsx?$/.test(file)) continue;
    const content = readFileSync(path.join("src", file), "utf8");
    for (const [, id] of content.matchAll(/PLACEHOLDER\[(PH-[A-Z0-9-]+)\]:/g)) {
      assert.ok(placeholderRegistry[id as PlaceholderId], `Unknown marker ${id} in ${file}`);
      markers.add(id as PlaceholderId);
    }
  }

  assert.deepEqual([...markers].sort(), Object.keys(placeholders).sort());
  const assetIds = gallery.map(({ assetId }) => assetId);
  for (const id of assetIds) {
    assert.equal(placeholderRegistry[id]?.kind, "image");
  }

  const resourceIds = new Set<string>(resources.map(({ id }) => id));
  for (const task of tasks) {
    for (const id of task.resourceIds) assert.ok(resourceIds.has(id), `Unknown resource ${id}`);
  }
  assert.ok(resources.every((resource) => resource.availability === "public"));
  assert.deepEqual(resources.map(({ id }) => id), ["official-competition", "official-conference", "technical-reference", "competition-contact"]);
  for (const id of ["PH-GALLERY-001", "PH-GALLERY-002", "PH-ORGANIZER-LOGO-001"] as const) {
    assert.equal(placeholders[id].status, "removed");
    assert.equal(placeholders[id].currentValue, null);
  }
  assert.equal(placeholders["PH-DATASET-001"].status, "removed");
  assert.equal(placeholders["PH-DATASET-001"].currentValue, null);
  assert.equal(placeholders["PH-SPECIFICATIONS-001"].status, "removed");
  assert.equal(placeholders["PH-SPECIFICATIONS-001"].currentValue, null);
  assert.equal(placeholders["PH-PUBLIC-REFERENCE-001"].status, "verified");
});

test("the MVP supplies an empty dataset for every confirmed competition task", () => {
  assert.deepEqual(leaderboards.map(({ taskCategory }) => taskCategory), tasks.map(({ id }) => id));
  for (const dataset of leaderboards) {
    assert.equal(dataset.publicationStatus, "awaiting-results");
    assert.equal(dataset.entries.length, 0);
    assert.equal(dataset.metricDefinitions.length, 0);
    assert.equal(dataset.orderingRules.length, 0);
    assert.equal(typeof placeholderRegistry[dataset.placeholderId]?.currentValue, "string");
  }
});

test("reserved images and absent files resolve as unavailable", () => {
  assert.equal(getImageAsset("PH-ORGANIZER-LOGO-001"), null);
  const initialDirectory = process.cwd();
  try {
    process.chdir("tests");
    assert.equal(getImageAsset("PH-HERO-001"), null);
  } finally {
    process.chdir(initialDirectory);
  }
});
