import { test, expect } from "@playwright/test";

test("typing a time reveals the draft and its destination", async ({ page }) => {
  await page.goto("/#/chronos");
  await page.getByRole("option", { name: /Chess/ }).click();
  for (const time of ["02:00", "21:00"]) {
    await page.getByLabel("Start", { exact: true }).fill(time);
    await expect.poll(() => page.locator(".block.draft").evaluate(el => {
      const grid = el.closest(".scroll")!.getBoundingClientRect();
      const block = el.getBoundingClientRect();
      return block.top >= grid.top && block.top < grid.bottom;
    })).toBe(true);
  }
  await expect(page.getByTestId("save-destination")).toContainText("Entelechy only");
});
