import { expect, test } from "@playwright/test";

const T = new Date("2027-01-10T09:00:00Z");

test("pair, run a session with a pause, and see today's total", async ({ page }) => {
  await page.clock.install({ time: T });
  await page.goto("/");
  await page.clock.pauseAt(T.getTime() + 60_000); // time moves only when the test says so
  await expect(page.getByRole("heading", { name: "Pair this device" })).toBeVisible();
  await page.getByLabel("Passphrase").fill("e2e-pass");
  await page.getByRole("button", { name: "Pair" }).click();
  await expect(page.getByText(/^Synced /)).toBeVisible();

  await page.getByRole("button", { name: "Start" }).click();
  await page.clock.runFor(25 * 60_000);
  await page.getByRole("button", { name: "Pause" }).click();
  await page.clock.runFor(5 * 60_000);
  await page.getByRole("button", { name: "Resume" }).click();
  await page.clock.runFor(30 * 60_000);
  // The display ticks once a second; exact arithmetic is covered by the unit tests.
  await expect(page.getByRole("timer")).toHaveText(/^0:5[45]:\d\d$/);
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByRole("heading", { name: "Today: 55 m" })).toBeVisible();
  await expect(page.getByText(/^Synced /)).toBeVisible();
});

test("an unfinished session left for over 10 minutes asks how to finish", async ({ browser }) => {
  const context = await browser.newContext();
  const first = await context.newPage();
  await first.clock.install({ time: T });
  await first.goto("/");
  await first.getByRole("button", { name: "Start" }).click();
  await first.clock.runFor(40 * 60_000);
  await first.close(); // swiped away mid-session

  const later = await context.newPage();
  await later.clock.install({ time: new Date(T.getTime() + 90 * 60_000) });
  await later.goto("/");
  await expect(later.getByRole("heading", { name: "Unfinished session" })).toBeVisible();
  await later.getByRole("button", { name: /^Finish at / }).click();
  // Last seen was about 40 minutes in, not 90.
  await expect(later.getByRole("heading", { name: /^Today: (39|40) m$/ })).toBeVisible();
  await context.close();
});

test("works offline once loaded", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByText("Focus", { exact: true })).toBeVisible();
  await context.setOffline(false);
});

test("export, then restore into a fresh install with the same total", async ({ browser }, testInfo) => {
  const a = await browser.newContext();
  const pa = await a.newPage();
  await pa.clock.install({ time: T });
  await pa.goto("/");
  await pa.clock.pauseAt(T.getTime() + 60_000);
  await pa.getByRole("button", { name: "Start" }).click();
  await pa.clock.runFor(45 * 60_000);
  await pa.getByRole("button", { name: "Finish" }).click();
  await expect(pa.getByRole("heading", { name: "Today: 45 m" })).toBeVisible();
  const [download] = await Promise.all([pa.waitForEvent("download"), pa.getByRole("button", { name: "Export" }).click()]);
  const path = testInfo.outputPath("export.json");
  await download.saveAs(path);
  await a.close();

  const b = await browser.newContext();
  const pb = await b.newPage();
  await pb.clock.install({ time: new Date(T.getTime() + 2 * 60 * 60_000) });
  await pb.goto("/");
  await expect(pb.getByRole("heading", { name: "Today: 0 m" })).toBeVisible();
  await pb.getByText("Restore from file").locator("input").setInputFiles(path);
  await expect(pb.getByRole("status")).toHaveText("Restored: 2 records added, 0 already here.");
  await pb.reload();
  await expect(pb.getByRole("heading", { name: "Today: 45 m" })).toBeVisible();
  await b.close();
});
