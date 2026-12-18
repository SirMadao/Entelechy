import { expect, test } from "@playwright/test";

test("the Device page explains an unreadable backup", async ({ page }) => {
  await page.goto("/#/device");
  await page.locator(".restore-file input").setInputFiles({
    name: "example.json", mimeType: "application/json", buffer: Buffer.from("invalid")
  });
  await expect(page.getByTestId("data-message")).toContainText("nothing was restored");
  await expect(page.getByRole("button", { name: "Export", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
