import { expect, test } from "@playwright/test";

test("the badge rests between interactions and honours reduced motion", async ({ page }) => {
  await page.goto("/");
  const badge = page.locator(".cockpit .badge");
  await expect(badge.locator(".spin").first()).toHaveCSS("animation-name", "none");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await badge.click();
  await expect(badge.locator(".spin").first()).toHaveCSS("animation-name", "none");
});
