/**
 * Captures Phase 2.1B review screenshots with invented synthetic data only.
 * Needs two local production servers:
 *   CDC_APP_MODE=public npm run build && npx next start --hostname 127.0.0.1 --port 3210
 *   npm run build:demo && npm run start:demo -- --port 3212
 *   PUBLIC_URL=http://127.0.0.1:3210 DEMO_URL=http://127.0.0.1:3212 npm run screenshots
 */
import { mkdirSync } from "node:fs";
import { Buffer } from "node:buffer";
import { chromium, type Browser, type Page } from "@playwright/test";

const local = (value: string, label: string) => {
  const url = new URL(value);
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
    throw new Error(`${label} must be a local HTTP preview.`);
  }
  return url.origin;
};
const publicURL = local(process.env.PUBLIC_URL ?? "http://127.0.0.1:3210", "PUBLIC_URL");
const demoURL = local(process.env.DEMO_URL ?? "http://127.0.0.1:3212", "DEMO_URL");
const outDir = process.env.OUT_DIR ?? "docs/screenshots/phase21b";

type Theme = "light" | "dark";
const sizes = { desktop: { width: 1440, height: 900 }, tablet: { width: 768, height: 1024 }, mobile: { width: 390, height: 844 } } as const;
type Size = keyof typeof sizes;

const valid = (name: string, label = "invented demo content") => ({
  name,
  mimeType: "application/json",
  buffer: Buffer.from(JSON.stringify({ synthetic: true, label, frames: [{ id: 1, note: "invented" }, { id: 2, note: "invented" }] }, null, 2)),
});
const malformed = { name: "synthetic-broken.json", mimeType: "application/json", buffer: Buffer.from('{"synthetic": true,') };

async function open(browser: Browser, size: Size, theme: Theme, url: string) {
  const context = await browser.newContext({ viewport: sizes[size], reducedMotion: "reduce", colorScheme: theme });
  await context.addInitScript((value) => { try { localStorage.setItem("cdc2026-appearance", value); } catch { /* ignore */ } }, theme);
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "networkidle" });
  return { page, context };
}

async function shot(page: Page, name: string, fullPage = true) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${outDir}/${name}.png`, fullPage });
  console.log(name);
}

const section = (page: Page, label: string) => page.getByRole("region", { name: label, exact: true });
const signIn = async (page: Page, identifier: string) => {
  await page.goto(`${demoURL}/login`, { waitUntil: "networkidle" });
  await page.getByLabel("Account identifier").fill(identifier);
  await page.getByLabel("Password", { exact: true }).fill("demo-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(/\/(dashboard|admin)$/);
};
const goto = async (page: Page, path: string) => {
  // Client-side navigation keeps the in-memory demo state.
  await page.evaluate((target) => {
    const link = Array.from(document.querySelectorAll("a")).find((anchor) => anchor.getAttribute("href") === target);
    if (!link) throw new Error(`No link to ${target}`);
    (link as HTMLAnchorElement).click();
  }, path);
  await page.waitForURL(new RegExp(`${path}$`));
  await page.waitForLoadState("networkidle");
};

async function publicPages(browser: Browser) {
  const jobs: [string, string, Size, Theme][] = [
    ["01-overview", "/", "desktop", "dark"],
    ["02-overview", "/", "desktop", "light"],
    ["03-challenge", "/challenge", "desktop", "dark"],
    ["04-challenge", "/challenge", "desktop", "light"],
    ["05-resources", "/resources", "desktop", "dark"],
    ["06-leaderboard", "/leaderboard", "desktop", "dark"],
    ["07-leaderboard", "/leaderboard", "desktop", "light"],
    ["08-public-portal", "/portal", "desktop", "dark"],
    ["09-public-portal", "/portal", "desktop", "light"],
    ["10-overview", "/", "tablet", "dark"],
    ["11-challenge", "/challenge", "tablet", "light"],
    ["12-overview", "/", "mobile", "light"],
    ["13-challenge", "/challenge", "mobile", "dark"],
    ["14-public-portal", "/portal", "mobile", "light"],
    ["15-leaderboard", "/leaderboard", "mobile", "light"],
  ];
  for (const [name, path, size, theme] of jobs) {
    const { page, context } = await open(browser, size, theme, publicURL + path);
    await shot(page, `${name}-${size}-${theme}`);
    await context.close();
  }
}

async function demoDesktop(browser: Browser, theme: Theme, prefix: string) {
  const { page, context } = await open(browser, "desktop", theme, `${demoURL}/login`);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await shot(page, `${prefix}1-login-errors-desktop-${theme}`);
  await page.getByLabel("Account identifier").fill("demo-team-01");
  await page.getByLabel("Password", { exact: true }).fill("demo-password");
  await page.getByLabel("Sign-in result").selectOption("failure");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("alert").first().waitFor();
  await shot(page, `${prefix}2-login-failure-desktop-${theme}`);
  await page.getByLabel("Sign-in result").selectOption("success");
  await page.getByLabel("Password", { exact: true }).fill("demo-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(/\/dashboard$/);

  await shot(page, `${prefix}3-team-dashboard-empty-desktop-${theme}`);
  await goto(page, "/submit");
  await page.getByRole("checkbox", { name: /independently invented synthetic data/ }).check();
  const detection = section(page, "Fish detection");
  await detection.locator("input[type=file]").setInputFiles(Array.from({ length: 7 }, (_, index) => valid(`synthetic-detection-${index + 1}.json`)));
  await detection.getByText("7 files selected", { exact: true }).waitFor();
  const tracking = section(page, "Fish tracking");
  await tracking.locator("input[type=file]").setInputFiles([valid("synthetic-tracking-a.json"), malformed]);
  await tracking.getByRole("button", { name: "Confirm demo submission" }).click();
  await tracking.getByRole("alert").waitFor();
  await shot(page, `${prefix}4-submit-states-desktop-${theme}`);

  await detection.getByRole("button", { name: "Confirm demo submission" }).click();
  await detection.getByText("7 files recorded locally.").waitFor();
  const prediction = section(page, "Motion prediction");
  await prediction.getByRole("button", { name: "Add built-in example" }).click();
  await prediction.getByRole("button", { name: "Confirm demo submission" }).click();
  await prediction.getByText(/Demo receipt/).waitFor();
  await tracking.getByRole("button", { name: /Remove synthetic-broken.json/ }).click();
  await tracking.getByRole("button", { name: "Confirm demo submission" }).click();
  await tracking.getByText(/Demo receipt/).waitFor();
  await shot(page, `${prefix}5-submit-recorded-desktop-${theme}`);

  await goto(page, "/dashboard");
  await shot(page, `${prefix}6-team-dashboard-populated-desktop-${theme}`);

  await goto(page, "/account");
  await page.getByLabel("Team name").fill("Synthetic Pelagic Team");
  await page.getByRole("button", { name: "Add member" }).click();
  await page.getByLabel("Member 1 name").fill("Synthetic Member One");
  await page.getByRole("button", { name: "Add member" }).click();
  await page.getByLabel("Member 2 name").fill("Synthetic Member Two");
  await page.getByLabel("Current password", { exact: true }).fill("x");
  await page.getByLabel("New password", { exact: true }).fill("y");
  await page.getByLabel("Confirm new password", { exact: true }).fill("z");
  await page.getByRole("button", { name: "Change password", exact: true }).click();
  await shot(page, `${prefix}7-account-settings-unsaved-desktop-${theme}`);
  await page.getByRole("button", { name: "Save team profile" }).click();

  await page.getByLabel("Quick switch identity").selectOption("demo-organizer");
  await page.waitForURL(/\/admin$/);
  await shot(page, `${prefix}8-organizer-dashboard-desktop-${theme}`);
  await goto(page, "/admin/submissions");
  await page.getByLabel("Filter by task").selectOption("detection");
  await shot(page, `${prefix}9-submission-management-desktop-${theme}`);
  await page.getByRole("button", { name: /^Inspect batch/ }).first().click();
  await page.getByRole("dialog", { name: "Batch inspection" }).waitFor();
  await shot(page, `${prefix}10-batch-inspection-desktop-${theme}`, false);
  await page.getByRole("button", { name: /^Open file synthetic-detection-2/ }).click();
  await page.getByRole("dialog", { name: "Synthetic JSON inspection" }).waitFor();
  await shot(page, `${prefix}11-submission-inspection-desktop-${theme}`, false);
  await page.getByRole("button", { name: "Close inspection" }).click();
  await goto(page, "/admin/accounts");
  await shot(page, `${prefix}12-account-management-desktop-${theme}`);
  await context.close();
}

async function demoMobile(browser: Browser, theme: Theme, prefix: string) {
  const { page, context } = await open(browser, "mobile", theme, `${demoURL}/login`);
  await shot(page, `${prefix}1-login-mobile-${theme}`);
  await signIn(page, "demo-team-02");
  await goto(page, "/submit");
  await page.getByRole("checkbox", { name: /independently invented synthetic data/ }).check();
  const detection = section(page, "Fish detection");
  await detection.getByRole("button", { name: "Add built-in example" }).click();
  await detection.getByRole("button", { name: "Confirm demo submission" }).click();
  await detection.getByText(/Demo receipt/).waitFor();
  await shot(page, `${prefix}2-submit-mobile-${theme}`);
  await goto(page, "/dashboard");
  await shot(page, `${prefix}3-team-dashboard-mobile-${theme}`);
  await page.getByLabel("Quick switch identity").selectOption("demo-organizer");
  await page.waitForURL(/\/admin$/);
  await shot(page, `${prefix}4-organizer-dashboard-mobile-${theme}`);
  await goto(page, "/admin/submissions");
  await shot(page, `${prefix}5-submission-management-mobile-${theme}`);
  await context.close();
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  try {
    await publicPages(browser);
    await demoDesktop(browser, "dark", "20-");
    await demoDesktop(browser, "light", "30-");
    await demoMobile(browser, "light", "40-");
    await demoMobile(browser, "dark", "50-");
  } finally {
    await browser.close();
  }
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
