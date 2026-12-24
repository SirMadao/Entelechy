import { expect, test, type Page } from "@playwright/test";

// One-handed use on an iPhone, with the notch and home bar an installed app has.
const NOTCH = 59, HOME = 34;

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone layout");
  await page.setViewportSize({ width: 393, height: 852 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: NOTCH, bottom: HOME } });
});

const top = (page: Page, selector: string) => page.locator(selector).evaluate((el) => el.getBoundingClientRect().top + scrollY);

test("the Modules menu stays in reach after scrolling", async ({ page }) => {
  await page.goto("/#/cockpit");
  await expect(page.locator(".cockpit .panel").first()).toBeVisible();
  const thumb = page.getByRole("button", { name: "Switch module" });
  await expect(thumb).toHaveCount(0);
  await page.evaluate(() => scrollTo(0, 900));
  await expect(thumb).toBeVisible();
  const box = (await thumb.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(852 - HOME);
  await thumb.click();
  await page.getByRole("dialog", { name: "Modules" }).getByRole("link", { name: "Athena" }).click();
  await expect(page.locator(".athena")).toBeVisible();
});

test("Chronos shows the day before the routine, and a tap brings up the form", async ({ page }) => {
  await page.goto("/#/chronos");
  await expect(page.locator(".week-template")).toBeVisible();
  expect(await top(page, ".chronos2 .agenda")).toBeLessThan(await top(page, ".chronos2 .selection"));
  expect(await top(page, ".chronos2 .selection")).toBeLessThan(await top(page, ".chronos2 .week-template"));
  await page.getByRole("option", { name: /Past paper/ }).click();
  await expect(page.getByRole("button", { name: "Save block" })).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".chronos2 .block.draft")).toBeInViewport();
  expect(await page.getByLabel("Minutes").evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
});

test("Sanctuary's Start needs no scrolling, and the stretch lists start folded", async ({ page }) => {
  await page.goto("/#/sanctuary");
  const start = page.getByRole("button", { name: "Start", exact: true });
  await expect(start).toBeVisible();
  const box = (await start.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(852 - HOME);

  await page.goto("/#/athlete");
  await expect(page.getByRole("button", { name: "Start night" })).toBeInViewport({ ratio: 0.5 });
  await page.getByText("18 moves in order").click();
  await expect(page.getByText("Shoulder rolls").first()).toBeVisible();
});

test("a long form opens clear of the notch and the home bar", async ({ page }) => {
  await page.goto("/#/athlete");
  await page.getByRole("button", { name: "Edit routine" }).first().click();
  // Measured once its entrance has finished moving it.
  const box = await page.getByRole("dialog").evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((a) => a.finished));
    const { top, bottom } = el.getBoundingClientRect();
    return { top, bottom };
  });
  expect(box.top).toBeGreaterThanOrEqual(NOTCH);
  expect(box.bottom).toBeLessThanOrEqual(852 - HOME);
});

test("older workouts fold away", async ({ page }) => {
  await page.goto("/#/athlete");
  await page.getByRole("button", { name: "Workouts", exact: true }).click();
  for (let i = 1; i <= 9; i++) {
    await page.getByRole("button", { name: i === 1 ? "Log workout" : "Log again" }).first().click();
    await page.getByLabel("Workout name").fill(`Session ${i}`);
    await page.getByLabel("Exercise name").fill("Push-ups");
    await page.getByLabel("Reps").fill(String(10 + i));
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  const oldest = page.locator("article").filter({ hasText: "Session 1 ·" });
  await expect(oldest).toBeHidden();
  await page.getByText("Older workouts · 1").click();
  await expect(oldest).toBeVisible();
});
