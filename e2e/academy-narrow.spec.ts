import { expect, test } from "@playwright/test";

test("narrow topic lists wrap and expose revision status to keyboard users", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto("/#/academy");
  const list = page.getByRole("group", { name: "Revision topics" });
  const ticks = list.getByRole("button");
  await expect(ticks.first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 375, 393]) {
    await page.setViewportSize({ width, height: 760 });
    for (const subject of await page.locator(".subjects .row button").all().then(items => items.slice(0, 3))) {
      await subject.click();
      await expect(ticks.first()).toBeVisible();
      expect(await list.evaluate(el => {
        const fits = (x: Element) => x.scrollWidth <= x.clientWidth + 1;
        return fits(el) && [...el.querySelectorAll("li > *")].every(fits)
          && [...el.querySelectorAll("button")].every(b => b.ariaLabel && b.offsetWidth >= 44 && b.offsetHeight >= 44);
      })).toBe(true);
    }
  }
  await list.focus();
  await page.keyboard.press("Tab");
  const tick = ticks.first();
  await expect(tick).toBeFocused();
  await expect(tick).toHaveAccessibleDescription(/.+/);
  await tick.press("Enter");
  await expect(tick).toHaveAttribute("aria-pressed", "true");
  await tick.press("Space");
  await expect(tick).toHaveAttribute("aria-pressed", "false");
});
