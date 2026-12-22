import { test, expect } from "@playwright/test";

test("Academy and Chronos share legible labels and fit the viewport", async ({ page }) => {
  for (const [route, id] of [["academy", "next-title"], ["chronos", "acts-title"]]) {
    await page.goto("/#/" + route);
    const heading = page.locator("#" + id);
    await expect(heading).toHaveCSS("text-transform", "none");
    await expect(heading).toHaveCSS("font-family", /Oxanium/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test("every module shares one heading face, panel shape and entrance", async ({ page }) => {
  const looks = new Set<string>();
  for (const route of ["cockpit", "chronos", "sanctuary", "academy", "odyssey", "athlete", "device"]) {
    await page.goto("/#/" + route);
    const panel = page.locator(".shell .panel:has(h2)").first();
    await expect(panel).toBeVisible();
    await expect(panel).toHaveCSS("animation-name", "deck-rise");
    looks.add(await page.evaluate(() => {
      const style = (selector: string) => getComputedStyle(document.querySelector(selector)!);
      const box = style(".shell .panel:has(h2)"), title = style(".shell .top h1"), heading = style(".shell .panel h2");
      return [title.fontFamily, title.fontSize, heading.fontFamily, heading.fontSize, box.borderRadius, box.borderColor].join("|");
    }));
  }
  expect([...looks]).toHaveLength(1);
});
