import { expect, test } from "@playwright/test";

const publicPages = [
  { path: "/", title: "Modeling Life Underwater" },
  { path: "/challenge", title: "Challenge" },
  { path: "/portal", title: "Competition Portal" },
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
  await expect(navigation.getByRole("link", { name: "Leaderboard", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/leaderboard");

  await navigation.getByRole("link", { name: "Resources", exact: true }).click();
  await expect(page).toHaveURL("/resources");
  await expect(page.getByRole("link", { name: /View public helper repository/ })).toHaveAttribute(
    "href", "https://github.com/Lukas-Moroz/fish-tracking-coco-tools",
  );
});

test("public navigation keeps the active page in sync with browser history", async ({ page }) => {
  await page.goto("/");
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  const overview = navigation.getByRole("link", { name: "Overview", exact: true });
  const challenge = navigation.getByRole("link", { name: "Challenge", exact: true });
  const resources = navigation.getByRole("link", { name: "Resources", exact: true });
  await expect(overview).toHaveAttribute("aria-current", "page");
  await challenge.click();
  await expect(challenge).toHaveAttribute("aria-current", "page");
  await resources.click();
  await expect(resources).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(page).toHaveURL("/challenge");
  await expect(challenge).toHaveAttribute("aria-current", "page");
  await page.goForward();
  await expect(page).toHaveURL("/resources");
  await expect(resources).toHaveAttribute("aria-current", "page");
  await expect(navigation.locator('[aria-current="page"]')).toHaveCount(1);
});

test("the mobile menu opens, lists every destination, and closes with Escape", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Open menu" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  const menu = page.getByRole("navigation", { name: "Mobile navigation" });
  for (const name of ["Overview", "Challenge", "Resources", "Leaderboard", "Portal", "IEEE CDC 2026 official website"]) {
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
      if (path === "/" && width === 320) {
        const resultLinks = page.locator("#results").getByRole("list").getByRole("link");
        await expect(resultLinks).toHaveCount(3);
        for (const link of await resultLinks.all()) {
          const rowOverflow = await link.evaluate((row) => row.scrollWidth - row.clientWidth);
          expect(rowOverflow, "Overview leaderboard row at 320px").toBeLessThanOrEqual(0);
        }
      }
    }
  }
});

test("the gallery redirects to the dataset overview without the retired fish-school image", async ({ page }) => {
  await page.goto("/gallery");
  await expect(page).toHaveURL("/challenge");
  await expect(page.locator("#dataset").getByRole("heading", { level: 2 })).toBeVisible();
  await expect(page.getByRole("img", { name: /parrotfish/i })).toHaveCount(0);
  expect(await page.locator("#dataset img").count()).toBeLessThanOrEqual(1);
});

test("the appearance picker and adjacent header controls have distinct hit areas", async ({ page }) => {
  await page.goto("/challenge");
  const header = page.locator("header").first();
  const appearance = header.getByLabel("Appearance");
  for (const width of [320, 390, 768, 1023, 1024, 1279, 1280, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(appearance).toBeVisible();
    const distinct = await appearance.evaluate((select) => {
      const rect = select.getBoundingClientRect();
      const elements = [...select.closest("header")!.querySelectorAll("button, a")];
      return elements.filter((element) => element.getClientRects().length && !element.classList.contains("sr-only"))
        .every((element) => {
          const other = element.getBoundingClientRect();
          if (other.width === 0 || other.height === 0) return true;
          return rect.right <= other.left || rect.left >= other.right || rect.bottom <= other.top || rect.top >= other.bottom;
        });
    });
    expect(distinct, `Appearance overlaps a header control at ${width}px`).toBe(true);
    const clickable = await appearance.evaluate((select) => {
      const rect = select.getBoundingClientRect();
      return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === select;
    });
    expect(clickable, `Appearance is covered at ${width}px`).toBe(true);
    const menu = header.getByRole("button", { name: "Open menu" });
    if (await menu.isVisible()) {
      await menu.click();
      await expect(header.getByRole("button", { name: "Close menu" })).toBeVisible();
      await page.keyboard.press("Escape");
    }
  }
  for (const option of ["light", "dark", "system"]) {
    await appearance.selectOption(option);
    await expect(appearance).toHaveValue(option);
  }
});

test("the hero is typographic and the overview names the conference with an official link", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[aria-labelledby="hero-heading"] img')).toHaveCount(0);
  const hero = page.locator('[aria-labelledby="hero-heading"]');
  await expect(hero).toContainText("Honolulu");
  await expect(hero.getByRole("link", { name: /IEEE CDC 2026 official website/ })).toHaveAttribute("href", "https://cdc2026.ieeecss.org/");
  await expect(page.getByRole("heading", { name: "About IEEE CDC" })).toBeVisible();
  for (const name of ["Monique Chyba", "Huaijin Chen", "Lukas Moroz", "Peter Law"]) {
    await expect(page.getByRole("heading", { name })).toBeVisible();
  }
  await expect(page.getByText("Official competition results will be available following organizer review.")).toBeVisible();
});

test("the Challenge page describes input, output, and objective for each task with an illustration", async ({ page }) => {
  await page.goto("/challenge");
  for (const task of ["Detection", "Tracking", "Prediction"]) {
    const section = page.locator(`#${task.toLowerCase()}`);
    await expect(section.getByRole("heading", { name: task, exact: true })).toBeVisible();
    for (const term of ["Input", "Expected output", "Research objective"]) await expect(section.getByText(term, { exact: true })).toBeVisible();
    await expect(section.getByRole("img", { name: /Illustrative diagram/ })).toBeVisible();
    await expect(section.getByText(/Illustrative diagram\. Invented positions/)).toBeVisible();
  }
});

test("no public page shows a placeholder identifier or filler text", async ({ page }) => {
  for (const { path } of publicPages) {
    await page.goto(path);
    const text = await page.locator("body").innerText();
    expect(/PH-[A-Z]/.test(text), path).toBe(false);
    expect(/lorem ipsum/i.test(text), path).toBe(false);
  }
});

test("the leaderboard shows an empty state for each task and never a table", async ({ page }) => {
  await page.goto("/leaderboard");
  for (const task of ["Detection", "Tracking", "Prediction"]) {
    await page.getByRole("tab", { name: task }).click();
    await expect(page.getByRole("region", { name: task })).toContainText("Official competition results will be available following organizer review.");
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

test("leaderboard restores the task as the URL fragment changes through browser history", async ({ page }) => {
  await page.goto("/leaderboard");
  const detection = page.getByRole("tab", { name: "Detection", exact: true });
  const tracking = page.getByRole("tab", { name: "Tracking", exact: true });
  await expect(detection).toHaveAttribute("aria-selected", "true");
  await page.evaluate(() => { window.location.hash = "tracking"; });
  await expect(tracking).toHaveAttribute("aria-selected", "true");
  await page.goBack();
  await expect(detection).toHaveAttribute("aria-selected", "true");
  await page.goForward();
  await expect(tracking).toHaveAttribute("aria-selected", "true");
});

test("default production has no active portal entry or upload controls", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Demo portal" })).toHaveCount(0);
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Portal", exact: true }).click();
  await expect(page).toHaveURL("/portal");
  await expect(page.getByText("The competition submission portal is not currently accepting submissions.")).toBeVisible();
  await expect(page.getByText("Participating teams will receive access instructions from the organizers.")).toBeVisible();
  for (const route of ["/portal", "/login", "/dashboard", "/submit", "/account", "/admin", "/admin/submissions", "/admin/accounts"]) {
    const response = await page.goto(route);
    const html = await response?.text() ?? "";
    expect(/Choose a fictional identity|Confirm demo submission|Sign in to the competition portal|Save team profile|Simulate password reset/.test(html), route).toBe(false);
    await expect(page.getByRole("heading", { level: 1, name: "Competition Portal" })).toBeVisible();
    await expect(page).toHaveTitle(/^Competition Portal \|/);
    await expect(page.getByRole("link", { name: "Return to the public site" })).toBeVisible();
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
    "https://cdc2026.ieeecss.org/",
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
