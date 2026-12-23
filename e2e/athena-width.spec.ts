import { expect, test, type Page } from "@playwright/test";

const dialog = (page: Page) => page.locator("dialog.athena-dialog");
const open = async (page: Page, hash = "") => { await page.goto(`/#/athena${hash}`); };

test("Athena keeps reading details beside the map on compact desktops", async ({ page }) => {
  await page.setViewportSize({ width: 931, height: 900 });
  await open(page);
  const hero = page.locator(".lib-hero");
  await expect(hero.locator(".star-map")).toBeVisible();
  expect(await hero.evaluate(el => el.querySelector("figure")!.clientWidth / el.clientWidth)).toBeLessThanOrEqual(.381);
  await page.getByRole("button", { name: "Add a book" }).click();
  await dialog(page).getByLabel("Title").fill("The Salt Archive and the Lighthouse at the End of the World");
  await dialog(page).getByLabel("Author").fill("Nora Vale");
  await dialog(page).getByLabel("How many chapters").fill("24");
  await dialog(page).getByRole("button", { name: /^Save/ }).click();
  await expect(dialog(page)).toHaveCount(0);
  await open(page);
  await expect(hero.locator(".now-reading .cover")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [931, 960, 1024, 1152, 1280, 1360]) {
    await page.setViewportSize({ width, height: 900 });
    const bounds = await hero.evaluate(el => {
      const box = (selector: string) => el.querySelector(selector)!.getBoundingClientRect();
      const map = box(".star-map");
      return {
        share: map.width / el.clientWidth, cover: box(".cover").width,
        details: box(".now-reading > div").width,
        fits: [...el.querySelectorAll(".acts > *, h3")].every(x => x.getBoundingClientRect().right <= map.left + 1),
      };
    });
    expect(bounds.share).toBeLessThanOrEqual(.381);
    expect(bounds.cover).toBeGreaterThanOrEqual(104);
    expect(bounds.cover).toBeLessThanOrEqual(160);
    expect(bounds.details).toBeGreaterThan(200);
    expect(bounds.fits).toBe(true);
  }
});
