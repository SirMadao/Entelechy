import { expect, test } from "@playwright/test";

test("instrument headers fit, controls are named and reduced motion stays still", async ({ page, isMobile }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    localStorage.setItem("entelechy.motion", "reduced");
    class SilentMic { start() {} stop() {} abort() {} }
    Object.assign(window, { SpeechRecognition: SilentMic, webkitSpeechRecognition: SilentMic });
  });
  const routes = ["cockpit", "chronos", "sanctuary", "academy", "athena", "athlete",
    "skills", "observatory", "odyssey", "device", "nexus"];
  for (const width of isMobile ? [393, 360] : [1440]) {
    await page.setViewportSize({ width, height: isMobile ? 852 : 900 });
    for (const route of routes) {
      await test.step(route + " at " + width, async () => {
        await page.goto("/#/" + route);
        const screen = page.locator(route === "nexus" ? "dialog.nx[open]" : 'main[data-module="' + route + '"]');
        await expect(screen.locator(route === "nexus" ? ".nx-phase" : ".panel:not(.loading)").first()).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        expect(await page.evaluate(() => document.getAnimations().filter(a => a.playState === "running").map(a => a.id))).toEqual([]);
        for (const role of ["button", "textbox", "combobox", "switch", "link"] as const) {
          await expect(screen.getByRole(role, { name: "", exact: true })).toHaveCount(0);
        }
      });
    }
  }
});
