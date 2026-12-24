import { expect, test } from "@playwright/test";
import { say, setup } from "./nexusVoice";

const small = "[aria-label=Nexus].nx-small";
const full = "dialog.nx[open]";

test("Nexus opens and closes things without covering the screen", async ({ page }) => {
  const lines = await setup(page);
  await page.goto("/#/cockpit");
  await say(page, "Hey Nexus");
  await expect(page.locator(small)).toHaveAttribute("data-phase", "Listening");
  await expect(page.locator(full)).toHaveCount(0);
  await say(page, "open the revision sheet");
  await expect(page.getByRole("heading", { name: "Revision Sheet" })).toBeVisible();
  await expect.poll(() => lines.at(-1)).toBe("Revision sheet, sir.");
  // It goes on listening for a moment, so "close it" needs no wake word.
  await expect(page.locator(small)).toHaveAttribute("data-phase", "Listening");
  await say(page, "close it");
  await expect(page).toHaveURL(/#\/cockpit$/);
  await expect.poll(() => lines.at(-1)).toBe("Closed, sir.");
  await expect(page.locator(small)).toHaveAttribute("data-phase", "Listening");
  await say(page, "open the chess plan");
  await expect(page).toHaveURL(/skill=chess&view=plan/);
  await say(page, "Hey Nexus open workouts");
  await expect(page.getByRole("button", { name: "Workouts", exact: true })).toHaveAttribute("aria-pressed", "true");
  // And within a screen that is already open.
  await say(page, "Hey Nexus go to football");
  await expect(page.getByRole("button", { name: "Football", exact: true })).toHaveAttribute("aria-pressed", "true");
  await say(page, "Hey Nexus open stretch history");
  const history = page.locator("details", { hasText: "Stretch history" }).last();
  await expect(history).toHaveAttribute("open", "");
  await say(page, "Hey Nexus close stretch history");
  await expect(history).not.toHaveAttribute("open", "");
  await say(page, "Hey Nexus thats all");
  await expect(page.locator(small)).toHaveCount(0);
});

test("Nexus starts the stretches and today's workout", async ({ page }) => {
  await setup(page);
  await say(page, "Hey Nexus start my night stretch");
  await expect(page.locator(".ath-player")).toContainText("night · Move 1");
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await say(page, "Hey Nexus start my morning stretch");
  await expect(page.locator(".ath-player")).toContainText("morning · Move 1");
  await say(page, "Hey Nexus start my workout");
  await expect(page.getByRole("heading", { name: "Your week" })).toBeVisible();
});

test("the full screen opens when there is something to confirm, or when asked", async ({ page }) => {
  await setup(page);
  await say(page, "Hey Nexus log 20 push-ups");
  await expect(page.locator(full)).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm" })).toBeVisible();
  await expect(page.locator(small)).toHaveCount(0);
  await expect(page.locator(full)).toHaveAttribute("data-phase", "Listening");
  await say(page, "Hey Nexus close Nexus");
  await expect(page.locator(full)).toHaveCount(0);
  await say(page, "Hey Nexus open Nexus");
  await expect(page.locator(full)).toBeVisible();
});

test("the small sign fits, shows over an open window, and closes with its button", async ({ page }, info) => {
  await setup(page);
  await page.goto("/#/cockpit");
  await say(page, "Hey Nexus");
  const sign = page.locator(small);
  await expect(sign).toBeVisible();
  const box = (await sign.boundingBox())!;
  const width = page.viewportSize()!.width;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width);
  await page.screenshot({ path: info.outputPath("small.png") });
  await sign.getByRole("button", { name: "Close Nexus" }).click();
  await expect(sign).toHaveCount(0);
});
