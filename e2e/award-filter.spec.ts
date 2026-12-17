import { expect, test } from "@playwright/test";

test("filter titles and achievements independently", async ({ page }) => {
  await page.goto("/#/odyssey?tab=titles");
  await page.locator(".award-filter select").selectOption("earned");
  await expect(page.getByRole("heading", { name: "Initiate" })).toBeVisible();
  await expect(page.locator(".odyssey article.locked")).toHaveCount(0);
  await page.getByRole("link", { name: "Achievements", exact: true }).click();
  await expect(page.getByRole("heading", { name: /^Achievements ·/i })).toBeVisible();
  await page.locator(".award-filter select").selectOption("earned");
  await expect(page.getByText("No achievements match this filter.")).toBeVisible();
  await page.locator(".award-filter select").selectOption("locked");
  await expect(page.getByRole("heading", { name: "First Light" })).toBeVisible();
});
