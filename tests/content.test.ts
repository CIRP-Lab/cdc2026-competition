import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { conference, eligibility } from "../src/content/competition";
import { gallery } from "../src/content/gallery";
import { organizerProfiles } from "../src/content/organizers";
import { placeholders } from "../src/content/placeholders";
import { faq, leaderboardCopy, portalPublicCopy } from "../src/content/site-copy";
import { leaderboards } from "../src/content/leaderboard";

test("the organizer roster has four comparable profiles with public sources and no headshots", () => {
  assert.deepEqual(organizerProfiles.map(({ name }) => name), ["Monique Chyba", "Huaijin Chen", "Lukas Moroz", "Peter Law"]);
  for (const person of organizerProfiles) {
    assert.equal(person.designation, "Organizing team");
    assert.match(person.initials, /^[A-Z]{2}$/);
    assert.ok(person.biography.length > 40 && person.biography.length < 220, `${person.name} biography length`);
    assert.match(person.link.url, /^https:\/\//);
    assert.ok(!("image" in person), "No headshot is used without confirmed reuse permission");
  }
});

test("conference facts match the verified IEEE pages", () => {
  assert.equal(conference.name, "65th IEEE Conference on Decision and Control");
  assert.equal(conference.dates, "December 15–18, 2026");
  assert.equal(conference.url, "https://cdc2026.ieeecss.org/");
  assert.match(eligibility.capacity, /six teams/);
});

test("public copy has no placeholder identifiers, filler text, or invented results", () => {
  const copy = JSON.stringify({ faq, leaderboardCopy, portalPublicCopy, organizerProfiles });
  assert.ok(!/PH-[A-Z]/.test(copy));
  assert.ok(!/lorem ipsum/i.test(copy));
  assert.equal(leaderboardCopy.pending, "Official competition results will be available following organizer review.");
  for (const dataset of leaderboards) assert.equal(dataset.entries.length, 0);
});

test("every file in public/assets is referenced by the registry", () => {
  const referenced = new Set<string>(
    Object.values(placeholders).flatMap((record) => (typeof record.currentValue === "object" && record.currentValue ? [record.currentValue.src] : [])),
  );
  for (const item of gallery) assert.ok(existsSync(path.join("public", "assets", `${item.id}.jpg`)));
  for (const file of readdirSync(path.join("public", "assets"))) assert.ok(referenced.has(`/assets/${file}`), `${file} is unreferenced`);
});

test("source files never render placeholder badges without the explicit review flag", () => {
  const badge = readFileSync("src/components/ui/placeholder-badge.tsx", "utf8");
  assert.match(badge, /SHOW_PLACEHOLDER_BADGES === "true"/);
  assert.ok(!/NODE_ENV/.test(badge));
});
