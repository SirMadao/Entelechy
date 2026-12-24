import { expect, test } from "@playwright/test";

// Every layer is blended again on every scrolled frame. A moving part without a
// clip, or a see-through layer behind the page, doubles or triples this quietly.
test("Scrolling blends little more than the page on every module", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "reads Chromium's layer list");
  await page.addInitScript(() => {
    localStorage.setItem("entelechy.motion", "full");
    localStorage.setItem("entelechy.graphics", "Cinematic");
  });
  const cdp = await page.context().newCDPSession(page);
  let layers: { width: number; height: number; drawsContent: boolean }[] = [];
  cdp.on("LayerTree.layerTreeDidChange", (e) => { if (e.layers) layers = e.layers; });
  await page.goto("/#/cockpit");
  await expect(page.locator(".cockpit")).toBeVisible();
  // Held still, the sliding title shows whether it splits the page: if it does,
  // the page is drawn a second time once the title arrives.
  await page.addStyleTag({ content: ".top h1 { animation-play-state: paused !important; }" });
  await cdp.send("DOM.enable");
  await cdp.send("LayerTree.enable");
  for (const route of ["cockpit", "chronos", "sanctuary", "academy", "athena", "odyssey", "athlete", "skills", "observatory"]) {
    await page.evaluate((r) => { location.hash = `#/${r}`; }, route);
    await expect(page.locator(`main[data-module=${route}] .panel`).first()).toBeVisible();
    // A layer larger than the window counts as one window: the rest is not drawn.
    const extra = () => page.evaluate(() => [innerWidth, innerHeight] as const).then(([wide, high]) =>
      layers.filter((l) => l.drawsContent).reduce((sum, l) => sum + Math.min(l.width, wide) * Math.min(l.height, high), 0) / (wide * high) - 1);
    // Doors and entrances add layers of their own for the first second or two.
    await expect.poll(extra, { message: `extra windows of layers on ${route}`, timeout: 8000 }).toBeLessThan(2.7);
  }
});

test("A mouse wheel over the learning day scrolls the page, not the strip", async ({ page, isMobile }) => {
  test.skip(isMobile, "no mouse wheel");
  await page.goto("/#/cockpit");
  const strip = page.locator(".day-viewport");
  await strip.hover();
  const before = await strip.evaluate((el) => el.scrollLeft);
  const top = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 120);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(top);
  expect(await strip.evaluate((el) => el.scrollLeft)).toBe(before);
});

test("A module opens at its top, wherever the last one was scrolled to", async ({ page }) => {
  await page.goto("/#/cockpit");
  await expect(page.locator(".cockpit .week")).toBeVisible();
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await page.evaluate(() => { location.hash = "#/sanctuary"; });
  await expect(page.locator("main[data-module=sanctuary] .panel").first()).toBeVisible();
  expect(await page.evaluate(() => scrollY)).toBe(0);
});
