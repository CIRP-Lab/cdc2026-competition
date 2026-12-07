import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { resolveBasePath } from "../src/lib/application-mode";

const basePath = resolveBasePath(process.env.CDC_BASE_PATH);
const root = path.resolve("out");
const contentTypes: Readonly<Record<string, string>> = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".txt": "text/plain", ".jpg": "image/jpeg", ".woff2": "font/woff2",
};

async function main() {
  assert.ok(existsSync(path.join(root, ".nojekyll")), "Missing .nojekyll in the export");
  const staticAssets = path.join(root, "_next", "static");
  for (const filename of readdirSync(staticAssets, { encoding: "utf8", recursive: true })) {
    if (!filename.endsWith(".js")) continue;
    const content = readFileSync(path.join(staticAssets, filename), "utf8");
    assert.ok(!/Invented detection example|Demo Test Account|Sign in to the competition portal/.test(content), filename);
  }
  const server = createServer((request, response) => {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    const relative = pathname.startsWith(`${basePath}/`) ? pathname.slice(basePath.length) : null;
    const candidate = relative === null ? null : path.resolve(root, `.${relative}`);
    let file = candidate && candidate.startsWith(`${root}${path.sep}`) ? candidate : null;
    if (candidate === root) file = path.join(root, "index.html");
    if (file && existsSync(file) && statSync(file).isDirectory()) file = path.join(file, "index.html");
    const found = file !== null && existsSync(file);
    const target = found && file ? file : path.join(root, "404.html");
    response.writeHead(found ? 200 : 404, { "Content-Type": contentTypes[path.extname(target)] ?? "application/octet-stream" });
    response.end(readFileSync(target));
  });

  await new Promise<void>((resolve) => { server.listen(0, "127.0.0.1", resolve); });
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const origin = `http://127.0.0.1:${address.port}`;
  const site = origin + basePath;

  try {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));

      assert.equal((await page.goto(`${site}/`))?.status(), 200);
      const main = page.getByRole("navigation", { name: "Main navigation" });
      assert.equal(await main.getByRole("link", { name: "Challenge", exact: true }).getAttribute("href"), `${basePath}/challenge/`);
      await page.evaluate(() => { document.body.dataset.navigationProbe = "same-document"; });
      await main.getByRole("link", { name: "Challenge", exact: true }).click();
      await page.waitForURL(`${site}/challenge/`);
      assert.equal(await page.getByRole("heading", { name: "Challenge", exact: true }).isVisible(), true);
      assert.equal(await page.locator("body").getAttribute("data-navigation-probe"), "same-document");

      assert.equal((await page.goto(`${site}/gallery/`))?.status(), 200);
      await page.waitForURL(`${site}/challenge/`);
      for (const image of await page.getByRole("main").getByRole("img", { name: /parrotfish/i }).all()) {
        await image.scrollIntoViewIfNeeded();
        await image.evaluate((node) => (node as HTMLImageElement).decode());
        const source = await image.evaluate((node) => (node as HTMLImageElement).currentSrc);
        assert.equal(new URL(source).origin, origin, source);
        assert.ok(new URL(source).pathname.startsWith(`${basePath}/assets/`), source);
      }

      for (const route of ["portal", "login", "dashboard", "submit", "account", "admin", "admin/submissions", "admin/accounts"]) {
        const response = await page.goto(`${site}/${route}/`);
        assert.equal(response?.status(), 200, route);
        assert.equal(await page.getByRole("heading", { name: "Competition Portal" }).isVisible(), true, route);
        assert.equal(await page.locator("main input, main select, main textarea").count(), 0, route);
        assert.ok(!/Demo Test Account|Sign in to the competition portal|Confirm demo submission/.test(await response.text()), route);
      }

      assert.equal((await page.goto(`${site}/missing-page/`))?.status(), 404);
      const back = page.getByRole("link", { name: "Back to the competition homepage" });
      assert.equal(await back.getAttribute("href"), `${basePath}/`);
      await back.click();
      await page.waitForURL(`${site}/`);
      assert.deepEqual(errors, []);
      console.log(`Static pages, navigation, images, 404 and disabled demo verified at ${basePath || "/"}.`);
    } finally {
      await browser.close();
    }
  } finally {
    server.close();
  }
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
