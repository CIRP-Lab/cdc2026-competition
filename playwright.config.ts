import { defineConfig, devices } from "@playwright/test";

import { resolveApplicationMode } from "./src/lib/application-mode";

const demo = resolveApplicationMode({ ...process.env, NODE_ENV: "production" }) === "demo";
const port = 3210;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests",
  testMatch: demo ? "**/portal.spec.ts" : "**/site.spec.ts",
  use: { baseURL, trace: demo ? "off" : "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run start -- --hostname 127.0.0.1 --port ${port}`,
    url: baseURL,
    timeout: 30_000,
  },
});
