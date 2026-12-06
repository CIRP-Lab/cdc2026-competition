/**
 * Captures full-page review screenshots into docs/screenshots/.
 * Usage: npm run build && npm run start -- --port 3210, then
 *        BASE_URL=http://127.0.0.1:3210 npm run screenshots
 * Placeholder badges are hidden in production builds. Set SHOW_PLACEHOLDER_BADGES=true
 * when starting the server to capture a review build with every placeholder labeled.
 */
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const baseURL = process.env.BASE_URL ?? "http://127.0.0.1:3210";
const outDir = "docs/screenshots";
const viewports = [
  { name: "mobile", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1440, height: 900 },
] as const;
const routes = [
  { name: "home", path: "/" },
  { name: "gallery", path: "/gallery" },
  { name: "leaderboard", path: "/leaderboard" },
  { name: "resources", path: "/resources" },
] as const;

async function main() {
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();

  for (const { name: viewportName, width, height } of viewports) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" });
    const page = await context.newPage();
    for (const { name, path } of routes) {
      await page.goto(baseURL + path, { waitUntil: "networkidle" });
      // Scroll through the page so lazy-loaded images request their files.
      const total = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < total; y += height * 0.8) {
        await page.evaluate((top) => window.scrollTo(0, top), y);
        await page.waitForTimeout(120);
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: `${outDir}/${name}-${viewportName}.png`, fullPage: true });
      console.log(`${name}-${viewportName}`);
    }
    await context.close();
  }
  await browser.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
