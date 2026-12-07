import { expect, test, type Page } from "@playwright/test";
import { demoLimits } from "../src/services/portal/mock-service";
import { syntheticInvalidFiles, syntheticJson, syntheticOversizedJson, syntheticPayloadMarker } from "./fixtures/synthetic-files";

const team = "Demo Team 01";
const organizer = "Demo Organizer";

async function enterIdentity(page: Page, name: string) {
  await page.getByRole("button", { name: new RegExp(`^${name}\\b`) }).click();
  await expect(page).toHaveURL(name === organizer ? "/admin" : "/dashboard");
}

async function switchIdentity(page: Page, name: string) {
  await page.getByRole("link", { name: "Switch demo identity" }).click();
  await enterIdentity(page, name);
}

async function openTeamForm(page: Page) {
  await page.getByRole("link", { name: "Submit files", exact: true }).click();
  await expect(page).toHaveURL("/submit");
}

function taskUpload(page: Page, label: string) {
  const section = page.getByRole("region", { name: label, exact: true });
  return {
    section,
    input: section.locator("input[type=file]"),
    example: section.getByRole("button", { name: "Add built-in example" }),
    confirm: section.getByRole("button", { name: "Confirm demo submission" }),
  };
}

async function acknowledge(page: Page) {
  await page.getByRole("checkbox", { name: /independently invented synthetic data/ }).check();
}

test("one entry navigates from the public site to the selector and guards role routes", async ({ page }) => {
  await page.goto("/");
  const mainNav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(mainNav.getByRole("link", { name: "Demo portal" })).toHaveCount(1);
  await mainNav.getByRole("link", { name: "Demo portal" }).click();
  await expect(page).toHaveURL("/portal");
  await expect(page.getByText(/simulate authentication/)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Demo Team/ })).toHaveCount(4);
  await enterIdentity(page, team);
  await expect(page.getByRole("heading", { name: "Demo team dashboard" })).toBeVisible();

  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Select a demo organizer" })).toBeVisible();
  await page.getByRole("link", { name: "Go to the demo identity selector" }).click();
  await enterIdentity(page, organizer);
  await expect(page.getByRole("heading", { name: "Demo organizer dashboard" })).toBeVisible();
});

test("portal history preserves the active route and still enforces the current role", async ({ page }) => {
  await page.goto("/portal");
  await enterIdentity(page, organizer);
  const navigation = page.getByRole("navigation", { name: "Portal navigation" });
  const accounts = navigation.getByRole("link", { name: "Account management" });
  await accounts.click();
  await expect(page).toHaveURL("/admin/accounts");
  await expect(accounts).toHaveAttribute("aria-current", "page");

  await page.getByLabel("Quick switch identity").selectOption("demo-team-03");
  await expect(page).toHaveURL("/dashboard");
  const dashboard = navigation.getByRole("link", { name: "Dashboard", exact: true });
  await expect(dashboard).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(page).toHaveURL("/admin/accounts");
  await expect(page.getByRole("heading", { name: "Select a demo organizer" })).toBeVisible();
  await expect(accounts).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reset test account", exact: true })).toHaveCount(0);

  await page.goForward();
  await expect(dashboard).toHaveAttribute("aria-current", "page");
  await navigation.getByRole("link", { name: "Public site", exact: true }).click();
  await expect(page).toHaveURL("/");
});

test("team uploads reach the same organizer store across task, identity, and public navigation", async ({ page }) => {
  await page.goto("/portal");
  await enterIdentity(page, team);
  await openTeamForm(page);
  const detection = taskUpload(page, "Fish detection");
  await expect(detection.input).toBeDisabled();
  await expect(detection.example).toBeDisabled();
  await acknowledge(page);
  await detection.confirm.click();
  await expect(detection.section.getByRole("alert")).toContainText("Select at least one synthetic JSON file.");

  await detection.input.setInputFiles([
    syntheticJson("synthetic-detection-one.json"),
    syntheticJson("synthetic-detection-two.json"),
  ]);
  await expect(detection.section.getByRole("list", { name: /Selected files/ }).getByRole("listitem")).toHaveCount(2);
  await detection.confirm.click();
  await expect(detection.section.getByText("2 files recorded locally.")).toBeVisible();

  const tracking = taskUpload(page, "Fish tracking");
  await tracking.input.setInputFiles([
    syntheticJson("synthetic-tracking-one.json"),
    syntheticJson("synthetic-tracking-two.json"),
  ]);
  await tracking.confirm.click();
  await expect(tracking.section.getByText("2 files recorded locally.")).toBeVisible();
  const prediction = taskUpload(page, "Motion prediction");
  await prediction.example.click();
  await prediction.confirm.click();
  await expect(prediction.section.getByText(/Demo receipt demo-batch-/)).toBeVisible();

  await page.getByRole("link", { name: "Back to team dashboard" }).click();
  await page.getByLabel("Appearance").selectOption("Light");
  const batches = page.getByRole("list", { name: "Submission batches" }).getByRole("listitem");
  await expect(batches).toHaveCount(3);
  await batches.filter({ hasText: "Fish detection" }).getByText("Show all 2 files").click();
  await expect(page.getByText("synthetic-detection-one.json")).toBeVisible();

  await switchIdentity(page, "Demo Team 02");
  await expect(page.getByText("No synthetic submissions for this team.")).toBeVisible();
  await expect(page.getByText("synthetic-detection-one.json")).toHaveCount(0);
  await switchIdentity(page, organizer);
  await expect(page.getByRole("rowheader", { name: /^Demo Team/ })).toHaveCount(4);
  await expect(page.getByRole("list", { name: "Most recent batches" }).getByRole("listitem")).toHaveCount(3);
  await page.getByRole("navigation", { name: "Portal navigation" }).getByRole("link", { name: "Submission management" }).click();
  await expect(page.getByText("5 matching files in 3 batches")).toBeVisible();

  await page.getByLabel("Filter by team").selectOption("demo-team-02");
  await expect(page.getByText("0 matching files")).toBeVisible();
  await page.getByLabel("Filter by team").selectOption("demo-team-01");
  await page.getByLabel("Filter by task").selectOption("tracking");
  await expect(page.getByText("2 matching files")).toBeVisible();
  const inspect = page.getByRole("button", { name: /^Inspect synthetic-tracking-one.json/ });
  await inspect.click();
  const dialog = page.getByRole("dialog", { name: "Synthetic JSON inspection" });
  await expect(dialog.getByText(syntheticPayloadMarker, { exact: false })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Close inspection" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(inspect).toBeFocused();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByText("5 matching files")).toBeVisible();

  const mainNav = page.getByRole("navigation", { name: "Main navigation" });
  await mainNav.getByRole("link", { name: "Leaderboard", exact: true }).click();
  await expect(page.getByRole("region", { name: "Detection", exact: true }).getByText("Results have not been published")).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  await mainNav.getByRole("link", { name: "Demo portal" }).click();
  await expect(page.getByText("Active identity: Demo Organizer")).toBeVisible();
  await enterIdentity(page, organizer);
  await expect(page.getByRole("list", { name: "Most recent batches" }).getByRole("listitem")).toHaveCount(3);
});

test("invalid JSON, wrong extensions, and oversized files show usable errors", async ({ page }) => {
  await page.goto("/portal");
  await enterIdentity(page, team);
  await openTeamForm(page);
  await acknowledge(page);
  const upload = taskUpload(page, "Fish detection");

  await upload.input.setInputFiles([syntheticJson("synthetic-valid.json"), syntheticInvalidFiles.malformed]);
  await upload.confirm.click();
  await expect(upload.section.getByRole("alert")).toContainText("This file is not valid JSON.");
  await expect(upload.section.getByRole("status")).toHaveCount(0);
  await upload.section.getByRole("button", { name: /Remove synthetic-malformed.json/ }).click();
  await upload.confirm.click();
  await expect(upload.section.getByRole("status")).toContainText("1 file recorded locally.");

  await upload.input.setInputFiles([syntheticInvalidFiles.wrongExtension, syntheticOversizedJson(demoLimits.maxFileBytes)]);
  await upload.confirm.click();
  await expect(upload.section.getByRole("alert")).toContainText("Choose a file with a .json extension.");
  await expect(upload.section.getByRole("alert")).toContainText("This file exceeds the demo limit");
  await page.getByRole("link", { name: "Back to team dashboard" }).click();
  const history = page.getByRole("region", { name: "Submission history" });
  await expect(history.getByRole("listitem")).toHaveCount(1);
});

test("closing, reopening, and confirmed reset affect every demo identity", async ({ page }) => {
  await page.goto("/portal");
  await enterIdentity(page, organizer);
  await page.getByRole("button", { name: "Close demo submissions" }).click();
  await switchIdentity(page, team);
  await page.getByRole("link", { name: "View submission status" }).click();
  await acknowledge(page);
  const upload = taskUpload(page, "Fish detection");
  await expect(page.getByText("Demo submissions closed.")).toBeVisible();
  await expect(upload.input).toBeDisabled();
  await expect(upload.confirm).toBeDisabled();

  await page.getByRole("link", { name: "Back to team dashboard" }).click();
  await switchIdentity(page, organizer);
  await page.getByRole("button", { name: "Reopen demo submissions" }).click();
  await switchIdentity(page, team);
  await openTeamForm(page);
  await acknowledge(page);
  await upload.example.click();
  await upload.confirm.click();
  await expect(upload.section.getByText(/Demo receipt/)).toBeVisible();
  await page.getByRole("link", { name: "Back to team dashboard" }).click();
  await switchIdentity(page, organizer);
  await expect(page.getByRole("list", { name: "Most recent batches" }).getByRole("listitem")).toHaveCount(1);

  await page.getByRole("button", { name: "Reset demo" }).click();
  const confirmation = page.getByRole("dialog", { name: "Reset the demonstration?" });
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole("button", { name: "Cancel" }).click();
  await expect(confirmation).toBeHidden();
  await expect(page.getByRole("list", { name: "Most recent batches" }).getByRole("listitem")).toHaveCount(1);
  await page.getByRole("button", { name: "Reset demo" }).click();
  await confirmation.getByRole("button", { name: "Yes, clear all demo data" }).click();
  await expect(page).toHaveURL("/portal");
  await expect(page.getByText("Active identity: Public attendee")).toBeVisible();
  await enterIdentity(page, organizer);
  await expect(page.getByText("No demo submissions have been recorded yet.")).toBeVisible();
  await expect(page.getByText("Demo submissions open.")).toBeVisible();
});

test("an independent tab and a full refresh return to the initial demo state", async ({ page, context }) => {
  await page.goto("/portal");
  await enterIdentity(page, team);
  await openTeamForm(page);
  await acknowledge(page);
  const upload = taskUpload(page, "Motion prediction");
  await upload.example.click();
  await upload.confirm.click();
  await expect(upload.section.getByText(/Demo receipt/)).toBeVisible();
  await page.getByRole("link", { name: "Back to team dashboard" }).click();
  await switchIdentity(page, organizer);
  await page.getByRole("button", { name: "Close demo submissions" }).click();
  await expect(page.getByRole("list", { name: "Most recent batches" }).getByRole("listitem")).toHaveCount(1);

  const independentTab = await context.newPage();
  await independentTab.goto("/portal");
  await expect(independentTab.getByText("Active identity: Public attendee")).toBeVisible();
  await enterIdentity(independentTab, organizer);
  await expect(independentTab.getByText("No demo submissions have been recorded yet.")).toBeVisible();
  await expect(independentTab.getByText("Demo submissions open.")).toBeVisible();
  await independentTab.close();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Select a demo organizer" })).toBeVisible();
  await page.getByRole("link", { name: "Go to the demo identity selector" }).click();
  await enterIdentity(page, organizer);
  await expect(page.getByText("No demo submissions have been recorded yet.")).toBeVisible();
  await expect(page.getByText("Demo submissions open.")).toBeVisible();
});

test("file contents stay local, render as text, and use no persistent browser storage", async ({ page, context }) => {
  await page.addInitScript(() => {
    const calls: string[] = [];
    Object.defineProperty(window, "__demoStorageCalls", { value: calls });
    const guard = (target: object, method: string) => {
      const original = Reflect.get(target, method);
      if (typeof original !== "function") return;
      Reflect.set(target, method, new Proxy(original, {
        apply(fn, receiver, args) {
          calls.push(method);
          return Reflect.apply(fn, receiver, args);
        },
      }));
    };
    for (const method of ["setItem", "removeItem", "clear"]) guard(Storage.prototype, method);
    if (window.indexedDB) guard(IDBFactory.prototype, "open");
    if (window.caches) guard(CacheStorage.prototype, "open");
    if (navigator.serviceWorker) guard(ServiceWorkerContainer.prototype, "register");
    const cookie = Object.getOwnPropertyDescriptor(Document.prototype, "cookie");
    if (cookie?.set) Object.defineProperty(Document.prototype, "cookie", {
      ...cookie,
      set(value: string) {
        calls.push("cookie");
        cookie.set?.call(this, value);
      },
    });
  });

  const unexpectedRequests: { method: string; url: string }[] = [];
  context.on("request", (request) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method()) ||
        request.url().includes(syntheticPayloadMarker) ||
        (request.postData()?.includes(syntheticPayloadMarker) ?? false)) {
      unexpectedRequests.push({ method: request.method(), url: request.url() });
    }
  });

  await page.goto("/portal");
  await enterIdentity(page, team);
  await openTeamForm(page);
  await acknowledge(page);
  const upload = taskUpload(page, "Fish tracking");
  await upload.input.setInputFiles(syntheticJson("synthetic-inspection.json", `<img src="/${syntheticPayloadMarker}">`));
  await upload.confirm.click();
  await expect(upload.section.getByText(/Demo receipt/)).toBeVisible();
  await page.getByRole("link", { name: "Back to team dashboard" }).click();
  await switchIdentity(page, organizer);
  await page.getByRole("navigation", { name: "Portal navigation" }).getByRole("link", { name: "Submission management" }).click();
  await page.getByRole("button", { name: /^Inspect synthetic-inspection.json/ }).click();
  const dialog = page.getByRole("dialog", { name: "Synthetic JSON inspection" });
  await expect(dialog.locator("pre")).toContainText(syntheticPayloadMarker);
  await expect(dialog.locator("pre img")).toHaveCount(0);

  expect(unexpectedRequests).toEqual([]);
  expect(await page.evaluate(() => ({
    calls: Reflect.get(window, "__demoStorageCalls") as string[],
    local: localStorage.length,
    session: sessionStorage.length,
  }))).toEqual({ calls: [], local: 0, session: 0 });
  expect(await context.cookies()).toEqual([]);
});

test("file drops stay in the demo and require the acknowledgement", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/portal");
  await expect(page.getByRole("button", {
    name: "Demo Team 01 Simulated team · opens team dashboard", exact: true,
  })).toBeVisible();
  await enterIdentity(page, team);
  await openTeamForm(page);
  const upload = taskUpload(page, "Fish detection");
  const dropZone = upload.section.locator("label").filter({ has: page.locator("input[type=file]") });

  function dropFile(target: Element) {
    const data = new DataTransfer();
    data.items.add(new File(['{"synthetic":true}'], "synthetic-drop.json", { type: "application/json" }));
    const init = { bubbles: true, cancelable: true, dataTransfer: data };
    return {
      dragOverPrevented: !target.dispatchEvent(new DragEvent("dragover", init)),
      dropPrevented: !target.dispatchEvent(new DragEvent("drop", init)),
    };
  }

  const consumed = { dragOverPrevented: true, dropPrevented: true };
  await expect.poll(() => page.getByRole("heading", { level: 1 }).evaluate(dropFile)).toEqual(consumed);
  expect(await dropZone.evaluate(dropFile)).toEqual(consumed);
  await expect(upload.section.getByText("synthetic-drop.json")).toHaveCount(0);

  await acknowledge(page);
  expect(await dropZone.evaluate(dropFile)).toEqual(consumed);
  await expect(upload.section.getByText("synthetic-drop.json")).toBeVisible();
  await upload.confirm.click();
  await expect(upload.section.getByText(/Demo receipt/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("simulated sign-in validates fields, shows errors and loading, and never keeps the password", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("link", { name: /sign up|register|create account/i })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Return to the public site" })).toBeVisible();
  await expect(page.getByText(/Accounts are provisioned by the organizers/)).toBeVisible();

  await page.getByLabel("Password", { exact: true }).fill("invented-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Enter your account identifier.")).toBeVisible();
  await expect(page.getByLabel("Account identifier")).toBeFocused();
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
  await page.getByLabel("Account identifier").fill("demo-team-01");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Enter your password.")).toBeVisible();

  await page.getByLabel("Password", { exact: true }).fill("not-a-real-password");
  await page.getByLabel("Sign-in result").selectOption("failure");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Signing in…" })).toBeDisabled();
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("sign-in failed");
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");

  await page.getByRole("button", { name: /Demo Organizer/ }).click();
  await expect(page.getByLabel("Account identifier")).toHaveValue("demo-organizer");
  await page.getByLabel("Sign-in result").selectOption("success");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/admin");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");
});

test("synthetic login, profile settings, and the isolated test reset work across routes", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Account identifier").fill("demo-team-01");
  await page.getByLabel("Password", { exact: true }).fill("demo-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/dashboard");
  await expect(page.getByRole("button", { name: "Sign out" }).first()).toBeVisible();

  await openTeamForm(page);
  await acknowledge(page);
  const prediction = taskUpload(page, "Motion prediction");
  await expect(prediction.input).not.toHaveAttribute("multiple", "");
  const detection = taskUpload(page, "Fish detection");
  await expect(detection.input).toHaveAttribute("multiple", "");
  await detection.example.click();
  await detection.confirm.click();
  await expect(detection.section.getByText(/Demo receipt/)).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Portal navigation" });
  await nav.getByRole("link", { name: "Account settings" }).click();
  await page.getByLabel("Team name").fill("Synthetic Pelagic Team");
  await expect(page.getByText("You have unsaved changes.")).toBeVisible();
  await page.getByRole("button", { name: "Add member" }).click();
  await page.getByLabel("Member 1 name").fill("Synthetic Member");
  await page.getByRole("button", { name: "Discard changes" }).click();
  await expect(page.getByLabel("Team name")).toHaveValue("Demo Team 01");
  await page.getByLabel("Team name").fill("Synthetic Pelagic Team");
  await page.getByRole("button", { name: "Add member" }).click();
  await page.getByLabel("Member 1 name").fill("Synthetic Member");
  await page.getByRole("button", { name: "Add member" }).click();
  await page.getByLabel("Member 2 name").fill("Synthetic Temporary Member");
  await page.getByLabel("Member 1 name").fill("Synthetic Member Updated");
  await page.getByRole("button", { name: "Remove member 2" }).click();
  await page.getByLabel(/Short biography/).fill("An invented team profile for QA.");
  await nav.getByRole("link", { name: "Dashboard" }).click();
  const leave = page.getByRole("dialog", { name: "Leave without saving?" });
  await expect(leave).toBeVisible();
  await leave.getByRole("button", { name: "Keep editing" }).click();
  await expect(page).toHaveURL("/account");
  await page.getByRole("button", { name: "Save team profile" }).click();
  await expect(page.getByText("Synthetic team profile saved.")).toBeVisible();

  await page.getByLabel("Current password", { exact: true }).fill("a");
  await page.getByLabel("New password", { exact: true }).fill("b");
  await page.getByLabel("Confirm new password", { exact: true }).fill("c");
  await page.getByRole("button", { name: "Change password", exact: true }).click();
  await expect(page.getByText("The confirmation does not match the new password.")).toBeVisible();
  await expect(page.getByLabel("Confirm new password", { exact: true })).toBeFocused();
  for (const name of ["Current password", "New password", "Confirm new password"]) {
    await expect(page.getByLabel(name, { exact: true })).toHaveValue("");
  }
  await page.getByLabel("Current password", { exact: true }).fill("a");
  await page.getByLabel("New password", { exact: true }).fill("b");
  await page.getByLabel("Confirm new password", { exact: true }).fill("b");
  await page.getByLabel("Simulated result").selectOption("failure");
  await page.getByRole("button", { name: "Change password", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "password change failed" })).toBeVisible();
  await expect(page.getByLabel("Current password", { exact: true })).toHaveValue("");
  await page.getByLabel("Current password", { exact: true }).fill("a");
  await page.getByLabel("New password", { exact: true }).fill("b");
  await page.getByLabel("Confirm new password", { exact: true }).fill("b");
  await page.getByLabel("Simulated result").selectOption("success");
  await page.getByRole("button", { name: "Change password", exact: true }).click();
  await expect(page.getByText("Simulated credential status: changed.")).toBeVisible();

  await page.getByText("Demonstration controls").click();
  await page.getByRole("button", { name: "Simulate session expiry" }).click();
  await expect(page).toHaveURL("/login");
  await expect(page.getByText("The demo session expired.")).toBeVisible();

  await page.getByLabel("Quick switch identity").selectOption("demo-test");
  await openTeamForm(page);
  await acknowledge(page);
  await prediction.example.click();
  await prediction.confirm.click();
  await expect(prediction.section.getByText(/Demo receipt/)).toBeVisible();

  await page.getByLabel("Quick switch identity").selectOption("demo-organizer");
  await expect(page).toHaveURL("/admin");
  const metrics = page.getByRole("region", { name: "Overview metrics" });
  await expect(metrics.getByText("Competition batches", { exact: true }).locator("..").getByRole("definition")).toHaveText("1");
  await expect(metrics.getByText("Competition files", { exact: true }).locator("..").getByRole("definition")).toHaveText("1");
  await nav.getByRole("link", { name: "Account management" }).click();
  await expect(page.getByRole("heading", { name: "Account management" })).toBeVisible();
  await page.getByRole("button", { name: "Reset test account", exact: true }).click();
  await page.getByRole("button", { name: "Confirm test-account reset" }).click();
  await expect(page.getByRole("status")).toContainText("Test account reset.");

  await nav.getByRole("link", { name: "Submission management" }).click();
  await expect(page.getByText("1 matching file")).toBeVisible();
  await expect(page.getByText("synthetic-prediction.json")).toHaveCount(0);
  await page.getByLabel("Quick switch identity").selectOption("demo-team-01");
  await nav.getByRole("link", { name: "Account settings" }).click();
  await expect(page.getByLabel("Team name")).toHaveValue("Synthetic Pelagic Team");
  await expect(page.getByLabel("Member 1 name")).toHaveValue("Synthetic Member Updated");
  await expect(page.getByLabel("Member 2 name")).toHaveCount(0);
  await expect(page.getByLabel(/Short biography/)).toHaveValue("An invented team profile for QA.");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Select a demo account" })).toBeVisible();
});

test("a large selection collapses into a summary, and batches open for organizer inspection", async ({ page }) => {
  await page.goto("/portal");
  await enterIdentity(page, team);
  await openTeamForm(page);
  await acknowledge(page);
  const upload = taskUpload(page, "Fish tracking");
  await upload.input.setInputFiles(Array.from({ length: 7 }, (_, index) => syntheticJson(`synthetic-frame-${index + 1}.json`)));
  await expect(upload.section.getByText("7 files selected", { exact: true })).toBeVisible();
  await expect(upload.section.getByRole("list", { name: /Selected files/ })).toBeHidden();
  await upload.section.getByText("7 files selected", { exact: true }).click();
  await expect(upload.section.getByRole("list", { name: /Selected files/ }).getByRole("listitem")).toHaveCount(7);
  await upload.confirm.click();
  await expect(upload.section.getByText("7 files recorded locally.")).toBeVisible();
  await expect(upload.section.getByText("Validation").first()).toBeVisible();
  await expect(upload.section.getByText("Not evaluated")).toBeVisible();

  await switchIdentity(page, organizer);
  await page.getByRole("navigation", { name: "Portal navigation" }).getByRole("link", { name: "Submission management" }).click();
  await page.getByLabel("Search filename or receipt").fill("frame-3");
  await expect(page.getByText("1 matching file in 1 batch")).toBeVisible();
  await page.getByRole("button", { name: /^Inspect batch demo-batch-1/ }).click();
  const dialog = page.getByRole("dialog", { name: "Batch inspection" });
  await expect(dialog.getByText("7", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Open file synthetic-frame-3.json" }).click();
  await expect(page.getByRole("dialog", { name: "Synthetic JSON inspection" })).toBeVisible();
});

test("each submission scenario produces a distinct, labeled state", async ({ page }) => {
  await page.goto("/portal");
  await enterIdentity(page, organizer);
  await page.getByRole("navigation", { name: "Portal navigation" }).getByRole("link", { name: "Account management" }).click();
  const scenario = page.getByLabel("Scenario", { exact: true });
  const detection = taskUpload(page, "Fish detection");
  const expectations = [
    ["upload-failure", "Upload failed"],
    ["validation-failure", "Format validation failed"],
    ["validation-pending", "Demo validation pending."],
    ["evaluation-pending", "Demo evaluation pending."],
    ["resubmission-unavailable", "Resubmission unavailable"],
    ["deadline-passed", "Submissions closed"],
  ] as const;

  for (const [value, label] of expectations) {
    await scenario.selectOption(value);
    await switchIdentity(page, team);
    await openTeamForm(page);
    if (value === "deadline-passed" || value === "resubmission-unavailable") {
      await expect(detection.section.getByText(label).first()).toBeVisible();
    } else {
      await acknowledge(page);
      await detection.example.click();
      await detection.confirm.click();
      await expect(detection.section.getByText(label).first()).toBeVisible();
      if (value === "validation-failure") {
        await expect(detection.section.getByRole("alert")).toContainText("No files were recorded.");
        await expect(detection.section.getByRole("list", { name: /Selected files/ }).getByRole("listitem")).toHaveCount(1);
        await expect(detection.section.getByText("No batches recorded yet.")).toBeVisible();
      }
    }
    await switchIdentity(page, organizer);
    await page.getByRole("navigation", { name: "Portal navigation" }).getByRole("link", { name: "Account management" }).click();
  }
});

test("the theme selector is available on portal pages", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByLabel("Appearance")).toBeVisible();
  await page.getByLabel("Appearance").selectOption("light");
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "light");
});
