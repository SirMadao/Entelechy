import { test, expect } from "@playwright/test";

test("navigation highlights the current destination and hides unfinished Practice", async ({ page }) => {
  await page.goto("/#/academy");
  const menu = page.getByRole("button", { name: "Modules" });
  if (await menu.isVisible()) await menu.click();
  await expect(page.getByRole("link", { name: "Academy", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "Practice", exact: true })).toHaveCount(0);
  if (await page.locator("dialog.menu").isVisible()) await page.getByRole("button", { name: "Close" }).click();
  await page.goto("/#/practice");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sanctuary");
});
