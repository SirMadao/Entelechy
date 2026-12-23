import { expect, test, type Page } from "@playwright/test";

/** Bugs found in the full test of 22 December 2026. */

async function markOnePaper(page: Page) {
  await page.goto("/#/academy");
  await page.getByRole("button", { name: "Past papers →" }).click();
  await page.getByLabel("Series").fill("June 2023");
  await page.getByLabel("Question for new part").last().focus();
  for (const line of ["1 3 surds", "2 5 integration by parts"]) {
    await page.keyboard.type(line);
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Question for new part").last()).toBeFocused();
  }
  await page.getByRole("button", { name: "Save mapping" }).click();
  await page.getByRole("button", { name: "Start marking" }).click();
}

test("focus after midnight still counts in the day that began at 04:00", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-01-10T00:50:00Z") });
  await page.goto("/#/sanctuary");
  await page.getByRole("button", { name: "Stopwatch", exact: true }).click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await page.clock.fastForward(20 * 60_000);
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.getByTestId("focus-today")).toHaveText("20m");
});

test("a long session that crossed midnight can be trimmed to a time after it", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-01-09T22:00:00Z") });
  await page.goto("/#/sanctuary");
  await page.getByRole("button", { name: "Stopwatch", exact: true }).click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await page.clock.fastForward(4 * 3_600_000);
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Over three hours" })).toBeVisible();
  const stopped = page.getByLabel("Stopped at (HH:MM)");
  await stopped.fill("03:00");
  await page.getByRole("button", { name: "Trim", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("between 22:00 and 02:00");
  await stopped.fill("00:30");
  await page.getByRole("button", { name: "Trim", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Over three hours" })).toHaveCount(0);
  await expect(page.getByTestId("focus-today")).toHaveText(/^2h (29|30)m$/);
});

test("marks not saved yet survive leaving the paper and reloading", async ({ page }) => {
  await markOnePaper(page);
  const score = page.getByLabel(/^Score for /).first();
  await score.fill("1");
  await page.getByLabel(/^Why marks were lost/).selectOption({ label: "Ran out of time" });
  await expect(page.getByTestId("draft-state")).toHaveText("Draft · 2 unsaved");
  await page.getByRole("button", { name: "← Overview" }).click();
  await page.getByRole("button", { name: "Past papers →" }).click();
  await expect(score).toHaveValue("1");
  await page.reload();
  await expect(score).toHaveValue("1");
  await expect(page.getByTestId("draft-state")).toHaveText("Draft · 2 unsaved");
  await page.getByRole("button", { name: "Save paper" }).click();
  await expect(page.getByTestId("draft-state")).toHaveText("Saved");
  // A saved mark can be changed or skipped, not blanked: an emptied box shows the mark that still counts.
  await score.fill("");
  await page.getByLabel(/^Score for /).last().focus();
  await expect(score).toHaveValue("1");
});

test.describe(() => {
  // The service worker's own requests would go round page.route.
  test.use({ serviceWorkers: "block" });

  test("a module file that is gone after an update reloads the app instead of breaking it", async ({ page }) => {
    // After a deploy the server answers a missing file with the app's page, not a 404.
    let loads = 0;
    page.on("domcontentloaded", () => { loads++; });
    await page.route("**/assets/Athlete-*.js", (r) => (loads < 2 ? r.fulfill({ contentType: "text/html", body: "<!doctype html>" }) : r.fallback()));
    await page.goto("/#/athlete");
    await expect(page.getByRole("button", { name: "Start morning" })).toBeVisible();
  });

  test("one screen failing leaves the rest of the app working", async ({ page }) => {
    await page.route("**/assets/Athlete-*.js", (r) => r.abort());
    await page.goto("/#/athlete");
    await expect(page.getByRole("alert")).toContainText("could not be shown");
    await page.evaluate(() => { location.hash = "#/academy"; });
    await expect(page.getByTestId("coverage")).toBeVisible();
  });
});

test("the app opens offline after one visit, Athlete included", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(async () => {
    const files = (await Promise.all((await caches.keys()).map(async (k) => (await caches.open(k)).keys()))).flat();
    return files.some((f) => /assets\/Athlete-.*\.js$/.test(f.url));
  }), { timeout: 15_000 }).toBe(true);
  await context.setOffline(true);
  await page.goto("/#/athlete");
  await page.reload();
  await expect(page.getByRole("button", { name: "Start morning" })).toBeVisible();
});

test("a practice item shorter than the shortest allowed is stopped by the form", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add practice item" }).click();
  const minutes = page.getByLabel("Suggested minutes");
  await minutes.fill("3");
  expect(await minutes.evaluate((el: HTMLInputElement) => el.validity.rangeUnderflow)).toBe(true);
});

test("exam countdown reads properly on the last days", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-05-25T09:00:00Z") });
  await page.goto("/#/academy");
  await expect(page.locator(".exams li").first()).toContainText("1 day");
  await expect(page.locator(".exams li").first()).not.toContainText("1 days");
});

test("a session started elsewhere shows on an open Cockpit without a sync", async ({ page, context }) => {
  await page.goto("/#/cockpit");
  await expect(page.locator(".now-card")).toBeVisible();
  await expect(page.getByRole("button", { name: "End", exact: true })).toHaveCount(0);
  await page.waitForTimeout(3000); // the first sync has been tried by now: this device isn't paired
  const other = await context.newPage();
  await other.goto("/#/sanctuary");
  await other.getByRole("button", { name: "Start", exact: true }).click();
  await expect(other.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "End", exact: true })).toBeVisible();
});
