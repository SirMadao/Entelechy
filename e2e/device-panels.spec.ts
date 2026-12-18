import { test, expect } from "@playwright/test";

test("paired devices fit the screen through confirmation", async ({ page }) => {
  const device = { id: "test", name: "Study computer", createdAt: 1, lastSeenAt: 1, revokedAt: null };
  await page.route("**/api/devices", r => r.fulfill({ json: { devices: [device] } }));
  await page.route("**/api/me", r => r.fulfill({ json: { device } }));
  await page.route("**/api/sync/pull*", r => r.fulfill({ json: { records: [], last: 0, more: false } }));
  await page.goto("/#/device");
  const row = page.getByTestId("device-row");
  await expect(row).toContainText("this device");
  await row.getByText("Revoke", { exact: true }).click();
  await expect(row.getByText("Revoke this device")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await row.getByText("Cancel").click();
  await expect(row.getByText("Revoke", { exact: true })).toBeVisible();
});
