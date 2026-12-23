import { test, expect } from "@playwright/test";

test("navigation highlights the current destination and hides unfinished Practice", async ({ page }) => {
  await page.goto("/#/academy");
  const menu = page.getByRole("button", { name: "Modules" });
  if (await menu.isVisible()) await menu.click();
  await expect(page.getByRole("link", { name: "Academy", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "Practice", exact: true })).toHaveCount(0);
  if (await page.locator("dialog.menu").isVisible()) await page.getByRole("button", { name: "Close" }).click();
  await page.goto("/#/practice");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sanctuary");
});

test("Ctrl, Shift or middle-click on a module link stays in this window", async ({ page }) => {
  await page.goto("/#/cockpit");
  // In the installed app the browser opens a second window unless the click's
  // default is cancelled, so check that it is cancelled and this window moved.
  await page.evaluate(() => {
    const w = window as unknown as { kept: boolean[] };
    w.kept = [];
    for (const type of ["click", "auxclick"]) window.addEventListener(type, e => { if ((e.target as Element).closest("a")) w.kept.push(e.defaultPrevented); });
  });
  const menu = page.getByRole("button", { name: "Modules" });
  const go = async (name: string, how: Parameters<ReturnType<typeof page.getByRole>["click"]>[0]) => {
    if (await menu.isVisible()) await menu.click();
    await page.getByRole("link", { name, exact: true }).click(how);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
  };
  await go("Odyssey", { modifiers: ["Shift"] });
  await go("Athlete", { modifiers: ["ControlOrMeta"] });
  await go("Academy", { button: "middle" });
  const kept = await page.evaluate(() => (window as unknown as { kept: boolean[] }).kept);
  expect(kept).toHaveLength(3);
  expect(kept.every(Boolean)).toBe(true);
});

test("navigation brackets track the selected link after the group above it folds", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/#/cockpit");
  const nav = page.locator(".side-nav nav");
  const lock = nav.locator(".nav-lock");
  const aligned = async () => {
    await expect(lock).toHaveAttribute("data-on", "");
    await expect.poll(() => nav.evaluate(el => {
      const link = el.querySelector("a[aria-current]")!.getBoundingClientRect();
      const brackets = el.querySelector(".nav-lock")!.getBoundingClientRect();
      return Math.max(Math.abs(link.top - brackets.top), Math.abs(link.bottom - brackets.bottom));
    })).toBeLessThan(2);
  };
  await aligned();
  await nav.getByRole("link", { name: "Academy" }).click();
  await expect(nav.getByRole("link", { name: "Academy" })).toHaveAttribute("aria-current", "page");
  await aligned();
  await nav.getByRole("button", { name: /Command/ }).click();
  await expect(nav.getByRole("link", { name: "Cockpit" })).toHaveCount(0);
  await aligned();
});
