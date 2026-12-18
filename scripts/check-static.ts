import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { resolveBasePath, resolvePublicPortalUrl } from "../src/lib/application-mode";

const basePath = resolveBasePath(process.env.CDC_BASE_PATH);
const root = path.resolve("out");
const contentTypes: Readonly<Record<string, string>> = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".txt": "text/plain", ".jpg": "image/jpeg", ".woff2": "font/woff2",
};

async function main() {
  assert.ok(existsSync(path.join(root, ".nojekyll")), "Missing .nojekyll in the export");
  assert.match(readFileSync(path.join(root, "Inter-LICENSE.txt"), "utf8"), /Copyright.*The Inter Project Authors/);
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    const filename = path.join(entry.parentPath, entry.name);
    assert.ok(!entry.isSymbolicLink(), `Unexpected symlink in the export: ${filename}`);
    assert.ok(!entry.name.startsWith(".") || filename === path.join(root, ".nojekyll"), `Unexpected hidden path: ${filename}`);
    if (!entry.isFile() || !/\.(html|txt|css|js)$/.test(entry.name)) continue;
    const content = readFileSync(filename, "utf8");
    assert.ok(!/Invented (detection|tracking|prediction) example|Demo Test Account|demo-team-\d+|Confirm demo submission|Synthetic JSON inspection|Simulated format validation failed/i.test(content), `Demo content in ${filename}`);
    assert.ok(!/PH-(?:[A-Z]+-)+\d+|lorem ipsum|drive\.google\.com|docs\.google\.com/i.test(content), `Placeholder or private resource in ${filename}`);
    assert.ok(!/Local backend preview|\/api\/auth\/(login|session|change-password|access-key)|\/api\/team\/(profile|photo)|\/api\/admin\/teams|\/api\/(?:admin\/)?submissions|\/api\/admin\/competition\/settings|\/api\/(?:admin\/)?datasets?\b|Dataset releases|Operational export|Finalize batch|Copy receipt ID|Team onboarding|scrypt-v1/.test(content), `Backend code in ${filename}`);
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
    const id = "00000000-0000-4000-8000-000000000001";
    for (const [route, method] of [
      ["/api/auth/login", "POST"], ["/api/dataset", "GET"], [`/api/dataset/files/${id}`, "GET"],
      ["/api/admin/datasets", "GET"], [`/api/admin/datasets/${id}/verify`, "GET"], [`/api/admin/datasets/${id}`, "PATCH"], ["/api/auth/access-key", "POST"], ["/api/team/profile", "GET"], ["/api/team/photo", "PUT"], ["/api/admin/teams", "GET"],
      ["/api/submissions", "GET"], ["/api/submissions", "POST"], [`/api/submissions/${id}/files/${id}`, "PUT"],
      [`/api/submissions/${id}/finalize`, "POST"], [`/api/submissions/${id}/receipt`, "GET"],
      ["/api/admin/submissions", "GET"], ["/api/admin/submissions/overview", "GET"],
      ["/api/admin/submissions/export", "POST"], [`/api/admin/submissions/export/${id}`, "GET"],
      [`/api/admin/submissions/${id}/manifest`, "GET"], ["/api/admin/competition/settings", "PATCH"], [`/api/admin/submissions/${id}/files/${id}`, "GET"],
    ]) {
      assert.equal((await fetch(site + route, { method })).status, 404, route);
    }
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      const errors: string[] = [];
      const loadedAssets = new Set<string>();
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("response", (response) => {
        const { origin: responseOrigin, pathname } = new URL(response.url());
        if (responseOrigin !== origin || !pathname.includes("/_next/")) return;
        if (!pathname.startsWith(`${basePath}/_next/`) || response.status() >= 400) {
          errors.push(`${response.status()} ${pathname}`);
        } else {
          loadedAssets.add(path.extname(pathname));
        }
      });

      for (const [route, heading] of [
        ["resources/", "Resources"],
        ["leaderboard/", "Leaderboard"],
      ]) {
        assert.equal((await page.goto(`${site}/${route}`))?.status(), 200);
        assert.equal(await page.getByRole("heading", { level: 1, name: heading }).isVisible(), true, route);
      }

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
      for (const image of await page.locator("#dataset img").all()) {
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
        const portalUrl = resolvePublicPortalUrl(process.env);
        const link = page.getByRole("link", { name: "Sign in to the hosted portal" });
        assert.equal(await link.count(), portalUrl ? 1 : 0);
        if (portalUrl) assert.equal(await link.getAttribute("href"), portalUrl);
        assert.ok(!/Demo Test Account|Sign in to the competition portal|Confirm demo submission/.test(await response.text()), route);
      }

      for (const route of ["not-found/", "missing-page/"]) {
        assert.equal((await page.goto(`${site}/${route}`))?.status(), 404, route);
        assert.equal(await page.getByRole("heading", { level: 1, name: "Page not found" }).isVisible(), true, route);
      }
      const back = page.getByRole("link", { name: "Back to the competition homepage" });
      assert.equal(await back.getAttribute("href"), `${basePath}/`);
      await back.click();
      await page.waitForURL(`${site}/`);
      await page.evaluate(() => document.fonts.ready);
      for (const extension of [".css", ".js", ".woff2"]) {
        assert.ok(loadedAssets.has(extension), `No loaded ${extension} file under ${basePath || "/"}`);
      }
      let state = "private";
      await page.route("https://cdc2026-portal.cirp-lab.workers.dev/api/results", async route => {
        if (state === "offline") return route.abort();
        const rows = Array.from({length:4},(_,i) => ({rank:i+1,name:"Example "+i,affiliation:"Example University",percentage:"31.2500%"}));
        await route.fulfill({headers:{"Access-Control-Allow-Origin":"*"}, json:{boards:state==="private"?null:{detection:rows,tracking:rows,prediction:rows}}});
      });
      await page.goto(site+"/leaderboard/");
      await page.getByText("Results have not been published",{exact:true}).first().waitFor();
      state="published";
      await page.reload();
      for (const [width,colorScheme] of [[320,"light"],[1280,"dark"]] as const) {
        await page.setViewportSize({width,height:800});
        await page.emulateMedia({colorScheme});
        for (const name of ["Detection","Tracking","Prediction"]) {
          await page.getByRole("tab",{name}).click();
          const table = page.getByRole("table",{name:name+" results"});
          await table.waitFor();
          assert.equal(await table.getByText("31.2500%").count(),4);
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        }
      }
      state="offline";
      await page.reload();
      await page.getByRole("tabpanel").getByText(/temporarily unavailable/).waitFor();
      assert.equal(await page.getByRole("table").count(),0);
      state="private";
      await page.goto(site+"/leaderboard/");
      await page.getByText("Results have not been published",{exact:true}).first().waitFor();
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
