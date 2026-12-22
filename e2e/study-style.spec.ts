import { test, expect } from "@playwright/test";

test("Academy and Chronos share legible labels and fit the viewport", async ({ page }) => {
  for (const [route, id] of [["academy", "next-title"], ["chronos", "acts-title"]]) {
    await page.goto("/#/" + route);
    const heading = page.locator("#" + id);
    await expect(heading).toHaveCSS("text-transform", "uppercase");
    await expect(heading).toHaveCSS("font-family", /Mono/i);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
