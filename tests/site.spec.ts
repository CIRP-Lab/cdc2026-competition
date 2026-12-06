import { expect, test } from "@playwright/test";

const publicPages = [
  { path: "/", title: "Modeling Life Underwater" },
  { path: "/challenge", title: "Challenge" },
  { path: "/portal", title: "Demo portal unavailable" },
  { path: "/gallery", title: "Gallery" },
  { path: "/leaderboard", title: "Leaderboard" },
  { path: "/resources", title: "Resources" },
];

test("public routes and the not-found fallback respond", async ({ page }) => {
  for (const { path, title } of publicPages) {
    expect((await page.goto(path))?.status(), path).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
  }

  for (const path of ["/not-found", "/missing-competition-page"]) {
    expect((await page.goto(path))?.status(), path).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await page.getByRole("link", { name: "Back to the competition homepage" }).click();
    await expect(page).toHaveURL("/");
  }
});

test("internal links point to working routes and fragments", async ({ page, baseURL, request }) => {
  const destinations = new Map<string, Set<string>>();
  for (const { path } of publicPages) {
    await page.goto(path);
    const links = await page.locator("a[href]").evaluateAll((anchors) =>
      anchors.map((anchor) => (anchor as HTMLAnchorElement).href),
    );
    for (const href of links) {
      const link = new URL(href);
      if (link.origin !== baseURL) continue;
      const target = link.pathname + link.search;
      const fragments = destinations.get(target) ?? new Set<string>();
      if (link.hash) fragments.add(decodeURIComponent(link.hash.slice(1)));
      destinations.set(target, fragments);
    }
  }

  for (const [target, fragments] of destinations) {
    expect((await request.get(target)).status(), target).toBe(200);
    await page.goto(target);
    for (const fragment of fragments) {
      expect(await page.evaluate((id) => !!document.getElementById(id), fragment), `${target}#${fragment}`).toBe(true);
    }
  }
});

test("main navigation and the skip link work by keyboard", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  await navigation.getByRole("link", { name: "Resources", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(navigation.getByRole("link", { name: "Gallery", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/gallery");

  await navigation.getByRole("link", { name: "Resources", exact: true }).click();
  await expect(page).toHaveURL("/resources");
  await expect(page.getByRole("link", { name: /View public helper repository/ })).toHaveAttribute(
    "href", "https://github.com/Lukas-Moroz/fish-tracking-coco-tools",
  );
});

test("the mobile menu opens, lists every destination, and closes with Escape", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Open menu" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  const menu = page.getByRole("navigation", { name: "Mobile navigation" });
  for (const name of ["Overview", "Challenge", "Resources", "Gallery", "Leaderboard", "Portal"]) {
    await expect(menu.getByRole("link", { name })).toBeVisible();
  }
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open menu" })).toBeFocused();
});

test("no page overflows horizontally at phone, tablet, and desktop widths", async ({ page }) => {
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const { path } of publicPages) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});

test("the gallery photos load with illustrative captions", async ({ page }) => {
  await page.goto("/gallery");
  const photos = page.getByRole("main").getByRole("img");
  await expect(photos).toHaveCount(3);
  for (const photo of await photos.all()) {
    await photo.scrollIntoViewIfNeeded();
    await expect(photo).toHaveJSProperty("complete", true);
    expect(await photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  }
  await expect(page.getByText(/Illustrative photograph/)).toHaveCount(3);
});

test("the gallery lightbox opens, steps by keyboard, and closes", async ({ page }) => {
  await page.goto("/gallery");
  const opener = page.getByRole("button", { name: "View larger: Anthias at Baker Island" });
  await opener.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Anthias at Baker Island" })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByRole("heading", { name: "Atlantic roughy in deep water" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test("the homepage still works when the photo request fails", async ({ page }) => {
  await page.route("**/_next/image?**", (route) => route.fulfill({ status: 404 }));
  await page.goto("/");
  await page.locator("#gallery").scrollIntoViewIfNeeded();
  await expect(page.getByText("Image unavailable").first()).toBeVisible();
  await expect(page.locator('[aria-labelledby="hero-heading"] img')).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Modeling Life Underwater" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Challenge" })).toBeVisible();
});

test("the leaderboard shows an empty state for each task and never a table", async ({ page }) => {
  await page.goto("/leaderboard");
  for (const task of ["Detection", "Tracking", "Prediction"]) {
    await page.getByRole("tab", { name: task }).click();
    await expect(page.getByRole("region", { name: task })).toContainText(`${task} results are awaiting publication.`);
  }
  await expect(page.getByRole("table")).toHaveCount(0);
});

test("a leaderboard fragment selects its task and tabs work by arrow key", async ({ page }) => {
  await page.goto("/leaderboard#prediction");
  await expect(page.getByRole("tab", { name: "Prediction" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("region", { name: "Prediction" })).toBeVisible();
  await page.getByRole("tab", { name: "Prediction" }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("tab", { name: "Tracking" })).toBeFocused();
  await expect(page.getByRole("tab", { name: "Tracking" })).toHaveAttribute("aria-selected", "true");
});

test("a malformed leaderboard fragment leaves the default task available", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/leaderboard#%");
  await page.getByRole("tab", { name: "Tracking" }).click();
  await expect(page.getByRole("region", { name: "Tracking" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("default production has no active portal entry or upload controls", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Demo portal" })).toHaveCount(0);
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Portal", exact: true }).click();
  await expect(page).toHaveURL("/portal");
  for (const route of ["/portal", "/login", "/dashboard", "/submit", "/account", "/admin", "/admin/submissions", "/admin/accounts"]) {
    const response = await page.goto(route);
    const html = await response?.text() ?? "";
    expect(/Choose a fictional identity|Confirm demo submission|Simulate sign-in|Save team profile|Simulate password reset/.test(html), route).toBe(false);
    await expect(page.getByRole("heading", { level: 1, name: "Demo portal unavailable" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Demo Team|Demo Organizer|Confirm demo submission/ })).toHaveCount(0);
    await expect(page.locator("main input, main textarea, main select")).toHaveCount(0);
  }
});

test("resources link to public references without exposing data or private documentation", async ({ page }) => {
  await page.goto("/resources");
  await expect(page.getByRole("link", { name: /View public helper repository/ })).toBeVisible();
  const links = await page.getByRole("main").getByRole("link").evaluateAll((anchors) =>
    anchors.map((element) => (element as HTMLAnchorElement).href),
  );
  expect(links.filter((url) => /^https?:/.test(url) && !url.includes("127.0.0.1"))).toEqual([
    "https://cdc2026.ieeecss.org/students/student-competition",
    "https://github.com/Lukas-Moroz/fish-tracking-coco-tools",
  ]);
  await expect(page.getByText(/dataset download|public download|download annotations/i)).toHaveCount(0);
});

test("appearance follows the system and only the appearance preference persists", async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const appearance = page.getByLabel("Appearance");
  const background = () => page.locator("body").evaluate((element) => getComputedStyle(element).backgroundColor);
  await expect(appearance).toHaveValue("system");
  const dark = await background();

  await page.emulateMedia({ colorScheme: "light" });
  const light = await background();
  expect(light).not.toBe(dark);
  await appearance.selectOption("dark");
  expect(await background()).toBe(dark);
  await page.reload();
  await expect(appearance).toHaveValue("dark");
  expect(await background()).toBe(dark);
  await appearance.selectOption("light");
  expect(await background()).toBe(light);
  await appearance.selectOption("system");
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await background()).toBe(dark);

  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual(["cdc2026-appearance"]);
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
  expect(await context.cookies()).toEqual([]);
});
