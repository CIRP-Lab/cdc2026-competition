/**
 * Drives the local demo portal and saves review screenshots to docs/screenshots/phase2a/.
 * Uses only invented synthetic JSON. Usage:
 *   npm run build:demo && npm run start:demo -- --port 3210
 *   BASE_URL=http://127.0.0.1:3210 npm run screenshots:portal
 */
import { mkdirSync } from "node:fs";
import { Buffer } from "node:buffer";
import { chromium, type Page } from "@playwright/test";

const preview = new URL(process.env.BASE_URL ?? "http://127.0.0.1:3210");
if (preview.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(preview.hostname)) {
  throw new Error("Portal screenshots require a local HTTP preview.");
}
const baseURL = preview.origin;
const outDir = "docs/screenshots/phase2a";

const valid = (name: string, label: string) => ({
  name,
  mimeType: "application/json",
  buffer: Buffer.from(JSON.stringify({ synthetic: true, label, frames: [{ id: 1, note: "invented demo content" }] }, null, 2)),
});
const malformed = { name: "synthetic-broken.json", mimeType: "application/json", buffer: Buffer.from('{"synthetic": true,') };

async function shot(page: Page, name: string, fullPage = true) {
  if (fullPage) await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${outDir}/${name}.png`, fullPage });
  console.log(name);
}

const section = (page: Page, label: string) => page.getByRole("region", { name: label, exact: true });

async function main() {
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();

  // Desktop walkthrough
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto(`${baseURL}/portal`, { waitUntil: "networkidle" });
  await shot(page, "01-portal-selector-desktop");

  await page.getByRole("button", { name: /^Demo Team 01\b/ }).click();
  await page.waitForURL("**/dashboard");
  await shot(page, "02-team-dashboard-empty-desktop");

  await page.getByRole("link", { name: "Submit files", exact: true }).click();
  await page.waitForURL("**/submit");
  await shot(page, "03-submit-before-acknowledgement-desktop");

  await page.getByRole("checkbox", { name: /independently invented synthetic data/ }).check();
  const detection = section(page, "Fish detection");
  const tracking = section(page, "Fish tracking");
  const prediction = section(page, "Motion prediction");
  await detection.locator("input[type=file]").setInputFiles([valid("synthetic-detection-a.json", "a"), valid("synthetic-detection-b.json", "b")]);
  await tracking.locator("input[type=file]").setInputFiles([valid("synthetic-tracking.json", "t"), malformed]);
  await page.waitForTimeout(300);
  await shot(page, "04-submit-files-selected-desktop");

  await tracking.getByRole("button", { name: "Confirm demo submission" }).click();
  await detection.getByRole("button", { name: "Confirm demo submission" }).click();
  await prediction.getByRole("button", { name: "Add built-in example" }).click();
  await prediction.getByRole("button", { name: "Confirm demo submission" }).click();
  await page.getByText(/Demo receipt demo-batch-/).first().waitFor();
  await shot(page, "05-submit-receipt-and-error-desktop");

  await page.getByRole("link", { name: "Back to team dashboard" }).click();
  await page.waitForURL("**/dashboard");
  await shot(page, "06-team-dashboard-populated-desktop");

  await page.getByLabel("Quick switch identity").selectOption("demo-organizer");
  await page.waitForURL("**/admin");
  await shot(page, "07-organizer-dashboard-desktop");

  await page.getByLabel("Filter by team").selectOption("demo-team-01");
  await page.getByLabel("Filter by task").selectOption("tracking");
  await shot(page, "08-organizer-filtered-desktop");
  await page.getByLabel("Filter by team").selectOption("demo-team-02");
  await shot(page, "09-organizer-no-match-desktop", false);
  await page.getByRole("button", { name: "Clear filters" }).click();

  await page.getByRole("button", { name: /^Inspect synthetic-detection-a.json/ }).click();
  await shot(page, "10-organizer-json-inspection-desktop", false);
  await page.getByRole("button", { name: "Close inspection" }).click();

  await page.getByRole("button", { name: "Reset demo" }).click();
  await shot(page, "11-organizer-reset-confirmation-desktop", false);
  await page.getByRole("button", { name: "Cancel" }).click();

  await page.getByRole("button", { name: "Close demo submissions" }).click();
  await page.getByLabel("Quick switch identity").selectOption("demo-team-01");
  await page.waitForURL("**/dashboard");
  await page.getByRole("link", { name: "View submission status" }).click();
  await page.getByRole("checkbox", { name: /independently invented synthetic data/ }).check();
  await shot(page, "12-submit-closed-desktop");
  await context.close();

  // Mobile walkthrough
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", isMobile: true, hasTouch: true });
  const phone = await mobile.newPage();
  await phone.goto(`${baseURL}/portal`, { waitUntil: "networkidle" });
  await shot(phone, "20-portal-selector-mobile");
  await phone.getByRole("button", { name: /^Demo Team 03\b/ }).click();
  await phone.waitForURL("**/dashboard");
  await phone.getByRole("link", { name: "Submit files", exact: true }).click();
  await phone.getByRole("checkbox", { name: /independently invented synthetic data/ }).check();
  const phoneDetection = section(phone, "Fish detection");
  await phoneDetection.getByRole("button", { name: "Add built-in example" }).click();
  await phoneDetection.locator("input[type=file]").setInputFiles(malformed);
  await shot(phone, "21-submit-mobile");
  await phoneDetection.getByRole("button", { name: "Remove synthetic-broken.json, file 2" }).click();
  await phoneDetection.getByRole("button", { name: "Confirm demo submission" }).click();
  await phone.getByText(/Demo receipt demo-batch-/).first().waitFor();
  await phone.getByRole("link", { name: "Back to team dashboard" }).click();
  await shot(phone, "22-team-dashboard-mobile");
  await phone.getByLabel("Quick switch identity").selectOption("demo-organizer");
  await phone.waitForURL("**/admin");
  await shot(phone, "23-organizer-dashboard-mobile");
  await phone.getByRole("button", { name: /^Inspect synthetic-detection.json/ }).click();
  await shot(phone, "24-organizer-json-inspection-mobile", false);
  await mobile.close();

  await browser.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
