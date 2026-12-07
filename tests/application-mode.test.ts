import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveApplicationMode, resolveBasePath } from "../src/lib/application-mode";

test("the demo is explicit in production and export or unknown modes fail closed", () => {
  assert.equal(resolveApplicationMode({ NODE_ENV: "production" }), "public");
  assert.equal(resolveApplicationMode({ NODE_ENV: "development" }), "demo");
  assert.equal(resolveApplicationMode({ NODE_ENV: "production", CDC_APP_MODE: "demo" }), "demo");
  assert.equal(resolveApplicationMode({ NODE_ENV: "development", CDC_APP_MODE: "public" }), "public");
  assert.equal(resolveApplicationMode({ NODE_ENV: "development", CDC_APP_MODE: "live", CDC_ENABLE_DEMO_PORTAL: "true" }), "public");
  assert.equal(resolveApplicationMode({ NODE_ENV: "production", CDC_STATIC_EXPORT: "true", CDC_APP_MODE: "demo" }), "public");
  assert.equal(resolveApplicationMode({ NODE_ENV: "development", CDC_APP_MODE: "backend" }), "backend");
  assert.equal(resolveApplicationMode({ NODE_ENV: "production", CDC_STATIC_EXPORT: "true", CDC_APP_MODE: "backend" }), "public");
});

test("repository subpaths are normalized and invalid inputs fail the build setup", () => {
  assert.equal(resolveBasePath(), "");
  assert.equal(resolveBasePath("/"), "");
  assert.equal(resolveBasePath("/cdc2026-competition/"), "/cdc2026-competition");
  assert.throws(() => resolveBasePath("https://example.test/site"));
  assert.throws(() => resolveBasePath("/../site"));
});
