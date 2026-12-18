import { test, expect } from "@playwright/test";

test("a saved local session can retry a failed sync", async ({ page }) => {
  await page.route("**/api/sync/**", r => r.abort());
  await page.goto("/#/sanctuary");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  const footer = page.locator("footer.foot");
  await expect(footer).toContainText("Saved on this device · Sync failed · Retry", { timeout: 10000 });
  const retry = page.waitForRequest("**/api/sync/push");
  await footer.getByRole("button", { name: "Retry" }).click();
  await retry;
});
