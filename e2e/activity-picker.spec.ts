import { test, expect } from "@playwright/test";

test("Cockpit opens the picker and practice preselects the recorded activity", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Choose an activity", { exact: true }).click();
  await page.getByRole("button", { name: "Chess", exact: true }).click();
  await expect(page.locator(".activity-picker")).toContainText("Activity · Chess");
  await page.goto("/#/cockpit");
  await page.locator(".practice-launch").filter({ hasText: "Piano" }).click();
  await expect(page.locator(".activity-picker")).toContainText("Activity · Piano");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByTestId("active-activity")).toHaveText("Piano");
  await page.reload();
  await expect(page.getByTestId("active-activity")).toHaveText("Piano");
});
