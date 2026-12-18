import { test, expect } from "@playwright/test";

test("revision comes first and a topic can be mapped by touch or mouse", async ({ page }) => {
  await page.goto("/#/academy");
  await expect(page.locator(".overview-grid > section").first()).toHaveAttribute("aria-labelledby", "next-title");
  await page.getByRole("button", { name: "Past papers →" }).click();
  await page.getByLabel("Question for new part").focus();
  await page.keyboard.type("1 3 surds");
  await page.getByRole("option").filter({ hasText: /Surds and rationalising/ }).first().click();
  await expect(page.getByTestId("mapped-count")).toHaveText("1");
  await expect(page.getByRole("button", { name: "Save mapping" })).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
