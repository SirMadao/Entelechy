import { expect, test } from "@playwright/test";

// 16:32 London on Wed 14 April 2027 (BST).
const T = new Date("2027-04-14T15:32:00Z");

test("Cockpit opens first and shows the day, focus, XP and the next exam", async ({ page }) => {
  await page.clock.install({ time: T });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Today");
  await expect(page.getByTestId("clock")).toHaveText("16:32");
  await expect(page.getByTestId("focus-today")).toHaveText("0m");
  await expect(page.getByRole("heading", { name: "Level 1" })).toBeVisible();
  // Edexcel Further Maths CP1 is the first exam on the built-in list: Wed 12 May 2027.
  await expect(page.getByTestId("exam-days")).toHaveText("28 days");

  // A focus session from the Cockpit's own controls adds to today and earns XP.
  await page.goto("/#/sanctuary");
  await page.clock.pauseAt(T.getTime() + 60_000);
  await page.getByRole("button", { name: "Start" }).click();
  await page.goto("/#/cockpit");
  await expect(page.getByText("● Live")).toBeVisible();
  await page.clock.runFor(30 * 60_000);
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByText("● Paused")).toBeVisible();
  await page.getByRole("button", { name: "End" }).click();
  await expect(page.getByText("● Ready")).toBeVisible();
  await expect(page.getByTestId("focus-today")).toHaveText("30m");
  await expect(page.getByTestId("xp")).toHaveText("30");
  await expect(page.getByTestId("week")).toHaveText("30m");
});

test("today's schedule lists planned blocks and the briefing names the next one", async ({ page }) => {
  await page.addInitScript(() => { window.open = (() => null) as typeof window.open; });
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  await page.getByRole("option", { name: /Chess/ }).click();
  await page.getByLabel("Start").fill("19:00");
  await page.getByRole("button", { name: "Save and open Google ↗" }).click();
  await expect(page.locator(".toast")).toContainText("saved");
  await page.goto("/#/cockpit");
  await expect(page.getByLabel("Briefing")).toContainText("Next: Chess at 19:00.");
  await expect(page.locator(".schedule li")).toContainText(["19:00Chess30m"]);
});
