import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = "portal-out";
const files = readdirSync(root, { recursive: true, withFileTypes: true });
let auth = false;
for (const entry of files) {
  const path = join(entry.parentPath, entry.name);
  assert.ok(!entry.isSymbolicLink() && !/ \d+(\.|$)|\.(env|map|sql|pem|zip)$/i.test(entry.name), path);
  if (!entry.isFile() || !/\.(html|txt|css|js)$/.test(entry.name)) continue;
  const content = readFileSync(path, "utf8");
  assert.doesNotMatch(content, /Demo Test Account|demo-team-\d|Confirm demo submission|Synthetic login identifier|Local backend preview|access-key-v1:|scrypt-v1|AUTH_SECRET|BEGIN PRIVATE KEY/i, path);
  if (content.includes("/api/auth/login")) auth = true;
}
assert.ok(auth, "Missing authenticated portal client");
for (const route of ["login", "account", "dashboard", "submit", "admin", "admin/accounts", "admin/submissions"]) {
  assert.ok(existsSync(join(root, route, "index.html")), route);
}
const leaderboard = readFileSync(join(root, "leaderboard/index.html"), "utf8");
assert.ok(leaderboard.includes("/api/results"), "Hosted leaderboard missing public results endpoint");
assert.doesNotMatch(leaderboard, /https?:[^" ]+\/api\/results/, "Hosted results must stay same-origin");
assert.deepEqual(readFileSync(join(root, "_headers")), readFileSync("backend/portal-headers"));
console.log("Verified portal routes, header file and hosted client inventory.");
