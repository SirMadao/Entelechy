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
  await expect(gold).toHaveCSS("animation-duration", "34s");
  await expect(page.locator(".profile-crest .crest-hex")).toHaveCSS("animation-name", "none");
  if (!isMobile) {
    const tab = page.getByRole("navigation", { name: "Odyssey" }).getByText("Achievements");
    await tab.hover();
    await expect(tab).toHaveCSS("transform", "none");
    await expect.poll(() => tab.evaluate(el => getComputedStyle(el, "::after").animationName)).toBe("control-reflection");
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(gold).toHaveCSS("animation-name", "none");
});

test("the cockpit rim turns steadily and pointing at the reactor never jolts its bezel", async ({page, isMobile}) => {
  await page.goto("/#/cockpit");
  const rim = page.locator(".badge .scale-ring");
  await expect(rim).toHaveCSS("animation-duration", "40s");
  await expect(rim).toHaveCSS("animation-direction", "reverse");
  if (isMobile) return;
  await expect(page.locator(".flight")).toHaveCount(0);
  const bezel = page.locator(".reactor-bezel");
  await expect(bezel).toHaveCSS("transform", "none");
  const name = await bezel.evaluate(el => getComputedStyle(el).animationName);
  await page.locator(".reactor").hover();
  await expect(bezel).toHaveCSS("animation-name", name);
  await expect(bezel).toHaveCSS("transform", "none");
  await page.locator(".badge").hover();
  await expect(rim).toHaveCSS("animation-name", "spin");
});

test("Sanctuary turns the outer ring once with a steady idle readout", async ({ page }) => {
  await page.goto("/#/sanctuary");
  const rim = page.locator(".dial .spin.reverse");
  await moving(rim);
  await expect(rim).toHaveCSS("animation-duration", "56s");
  await expect(rim).toHaveCSS("animation-iteration-count", "1");
  await expect(page.locator(".dial-time")).toHaveCSS("transform", "none");
});
