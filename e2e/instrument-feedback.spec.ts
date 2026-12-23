import { expect, test, type Locator } from "@playwright/test";

async function moving(layer: Locator) {
  await expect(layer).toBeVisible();
  // Off-screen panels deliberately sleep on short displays.
  await layer.evaluate(el => el.parentElement!.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect(layer).toHaveCSS("animation-play-state", "running");
  const start = await layer.evaluate(el => getComputedStyle(el).transform);
  await expect.poll(() => layer.evaluate(el => getComputedStyle(el).transform)).not.toBe(start);
}

test("automatic slowdown keeps the spiral, level rim and gold orbit moving", async ({ page, isMobile }) => {
  await page.addInitScript(() => {
    addEventListener("DOMContentLoaded", () => { document.documentElement.dataset.lite = ""; });
    localStorage.setItem("entelechy.motion", "system");
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/#/cockpit");
  await expect(page.locator(".reactor .spin").first()).toHaveCSS("animation-play-state", "paused");
  await moving(page.locator(".reactor .vortex"));
  await moving(page.locator(".badge .scale-ring"));
  await page.goto("/#/odyssey");
  const gold = page.locator(".profile-crest .od-orbit");
  await moving(gold);
  if (!isMobile) {
    const tab = page.getByRole("navigation", { name: "Odyssey" }).getByText("Achievements");
    await tab.hover();
    await expect(tab).not.toHaveCSS("transform", "none");
    await expect.poll(() => tab.evaluate(el => getComputedStyle(el, "::after").opacity)).toBe("1");
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(gold).toHaveCSS("animation-name", "none");
});
