import { expect, test, type Page } from "@playwright/test";

const T = new Date("2027-01-10T09:00:00Z");
const focusToday = (page: Page) => page.getByTestId("focus-today");

test("pair, run a session with a pause, and see today's total", async ({ page }) => {
  await page.clock.install({ time: T });
  await page.goto("/#/device");
  await page.clock.pauseAt(T.getTime() + 60_000); // time moves only when the test says so
  await expect(page.getByRole("heading", { name: "Pair this device" })).toBeVisible();
  await page.getByLabel("Passphrase").fill("e2e-pass");
  await page.getByRole("button", { name: "Pair" }).click();
  await expect(page.getByText(/^Synced /)).toBeVisible();

  await page.goto("/#/sanctuary");
  await page.getByRole("button", { name: "Start" }).click();
  await page.clock.runFor(25 * 60_000);
  await page.getByRole("button", { name: "Pause" }).click();
  await page.clock.runFor(5 * 60_000);
  await page.getByRole("button", { name: "Resume" }).click();
  await page.clock.runFor(30 * 60_000);
  // 50-minute plan, 55 minutes focused: the dial shows overtime.
  await expect(page.getByRole("timer")).toHaveText("+00:05:00");
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(focusToday(page)).toHaveText("55m");
  await expect(page.getByText("+55 XP")).toBeVisible();
  await expect(page.getByText(/^Synced /)).toBeVisible();
});

test("counts down the planned length", async ({ page }) => {
  await page.clock.install({ time: T });
  await page.goto("/#/sanctuary");
  await page.clock.pauseAt(T.getTime() + 60_000);
  await page.getByLabel("Custom length").fill("25");
  await page.getByRole("button", { name: "Start" }).click();
  await page.clock.runFor(10 * 60_000);
  await expect(page.getByRole("timer")).toHaveText("00:15:00");
  await expect(page.getByText("10 of 25 min")).toBeVisible();
});

test("an unfinished session left for over 10 minutes asks how to finish", async ({ browser }) => {
  const context = await browser.newContext();
  const first = await context.newPage();
  await first.clock.install({ time: T });
  await first.goto("/#/sanctuary");
  await first.getByRole("button", { name: "Start" }).click();
  await first.clock.runFor(40 * 60_000);
  // Fast-forwarding fires 160 "last seen" writes at once; on a slow CI machine the
  // page can close before the later ones reach IndexedDB. Wait until one from the
  // final minute has landed, so the test checks the app's rule, not machine speed.
  const lastSeen = () => first.evaluate(() => new Promise<number>((resolve, reject) => {
    const open = indexedDB.open("entelechy");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const get = open.result.transaction("meta").objectStore("meta").get("timer.lastSeen");
      get.onsuccess = () => { resolve((get.result?.value as number | undefined) ?? 0); open.result.close(); };
      get.onerror = () => reject(get.error);
    };
  }));
  await expect.poll(lastSeen).toBeGreaterThanOrEqual(T.getTime() + 39 * 60_000);
  await first.close(); // swiped away mid-session

  const later = await context.newPage();
  await later.clock.install({ time: new Date(T.getTime() + 90 * 60_000) });
  await later.goto("/"); // opens on Cockpit, which hands over to Sanctuary to ask
  await expect(later.getByRole("heading", { name: "Unfinished session" })).toBeVisible();
  await later.getByRole("button", { name: /^Finish at / }).click();
  // Last seen was about 40 minutes in, not 90 ("last seen" is written every 15 s).
  await expect(focusToday(later)).toHaveText(/^(38|39|40)m$/);
  await context.close();
});

test("works offline once loaded", async ({ page, context }) => {
  await page.goto("/#/sanctuary");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByText("● Live")).toBeVisible();
  await context.setOffline(false);
});

test("export, then restore into a fresh install with the same total", async ({ browser }, testInfo) => {
  const a = await browser.newContext();
  const pa = await a.newPage();
  await pa.clock.install({ time: T });
  await pa.goto("/#/sanctuary");
  await pa.clock.pauseAt(T.getTime() + 60_000);
  await pa.getByRole("button", { name: "Start" }).click();
  await pa.clock.runFor(45 * 60_000);
  await pa.getByRole("button", { name: "Finish" }).click();
  await expect(focusToday(pa)).toHaveText("45m");
  await pa.goto("/#/device");
  const [download] = await Promise.all([pa.waitForEvent("download"), pa.getByRole("button", { name: "Export" }).click()]);
  const path = testInfo.outputPath("export.json");
  await download.saveAs(path);
  await a.close();

  const b = await browser.newContext();
  const pb = await b.newPage();
  await pb.clock.install({ time: new Date(T.getTime() + 2 * 60 * 60_000) });
  await pb.goto("/#/device");
  await pb.getByText("Restore from file").locator("input").setInputFiles(path);
  await expect(pb.getByTestId("data-message")).toHaveText("Restored: 2 records added, 0 already here.");
  await pb.goto("/#/sanctuary");
  await expect(focusToday(pb)).toHaveText("45m");
  await b.close();
});

test("module navigation works on desktop and through the Modules menu", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Today");
  const menu = page.getByRole("button", { name: "Modules" });
  if (await menu.isVisible()) {
    // iPhone: the sidebar folds into the Modules menu, grouped the same way.
    await menu.click();
    await page.getByRole("dialog", { name: "Modules" }).getByRole("link", { name: "Academy" }).click();
  } else {
    await page.getByRole("navigation", { name: "Modules" }).getByRole("link", { name: "Academy" }).click();
  }
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Academy");
  // The module list marks where you are; on a phone it is folded away.
  if (!(await menu.isVisible())) await expect(page.getByRole("navigation", { name: "Modules" }).getByRole("link", { name: "Academy" })).toHaveAttribute("aria-current", "page");
});
