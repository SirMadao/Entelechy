import { expect, test } from "@playwright/test";

test("an iPhone Shortcut's sleep reaches the 168-hour week (D-084)", async ({ page, playwright, baseURL }) => {
  await page.goto("/#/device");
  await page.getByLabel("Device name").fill("Health test");
  await page.getByLabel("Passphrase").fill("e2e-pass");
  await page.getByRole("button", { name: "Pair" }).click();
  const panel = page.getByRole("region", { name: "iPhone health" });
  // Another run may have left a key behind.
  await panel.getByRole("button", { name: /^(Make a key|Replace or turn off)$/ }).click();
  const replace = panel.getByRole("button", { name: "Replace the key" });
  if (await replace.isVisible()) await replace.click();
  const key = (await panel.getByTestId("health-key").inputValue());
  await expect(panel.getByText("Find Health Samples")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // Sent as the phone does: no cookie and no origin. Made-up figures.
  const phone = await playwright.request.newContext({ baseURL: baseURL! });
  const now = Date.now();
  const time = (ago: number) => new Date(now - ago * 60_000).toISOString();
  const data = `sleep | ${time(300)} | ${time(1)} | Core\nheart | ${time(1)} | 61`;
  expect((await phone.post("/api/iphone", { data: { key: "not the key", data } })).status()).toBe(401);
  expect(await (await phone.post("/api/iphone", { data: { key, data } })).json()).toEqual({ message: "Got 1 night of sleep, 1 day of heart rate." });

  await page.reload();
  await expect(panel.getByRole("status")).toContainText("Got 1 night of sleep");
  await expect(page.getByTestId("health-latest")).toContainText("61 bpm");
  await expect(panel.getByTestId("health-key")).toHaveCount(0);
  if (process.env.HEALTH_SHOTS) {
    await panel.getByRole("button", { name: "Replace or turn off" }).click();
    await panel.getByRole("button", { name: "Replace the key" }).click();
    await page.evaluate(() => { document.documentElement.dataset.motion = "reduced"; });
    await panel.screenshot({ path: `${process.env.HEALTH_SHOTS}/${test.info().project.name}-panel.png` });
  }
  await page.goto("/#/observatory?tab=graphs");
  const week = page.getByRole("region", { name: "Your 168-hour week", exact: true });
  await expect(week.getByRole("listitem").filter({ hasText: "Sleep" })).toBeVisible();
  if (process.env.HEALTH_SHOTS) await page.evaluate(() => { document.documentElement.dataset.motion = "reduced"; });
  if (process.env.HEALTH_SHOTS) await page.waitForTimeout(2500);
  if (process.env.HEALTH_SHOTS) await week.screenshot({ path: `${process.env.HEALTH_SHOTS}/${test.info().project.name}-week.png` });

  await page.goto("/#/device");
  await panel.getByRole("button", { name: "Replace or turn off" }).click();
  await panel.getByRole("button", { name: "Turn off" }).click();
  await expect(panel.getByRole("button", { name: "Make a key" })).toBeVisible();
  expect((await phone.post("/api/iphone", { data: { key, data } })).status()).toBe(401);
});
