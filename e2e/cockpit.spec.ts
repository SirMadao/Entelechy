import { expect, test } from "@playwright/test";

// 16:32 London on Wed 14 April 2027 (BST).
const T = new Date("2027-04-14T15:32:00Z");

test("Cockpit opens first and shows the day, focus, XP and the next exam", async ({ page }) => {
  await page.clock.install({ time: T });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Today");
  await expect(page.getByTestId("clock")).toHaveText("16:32");
  await expect(page.getByTestId("focus-today")).toHaveText("0m");
  // Athena's card styles once leaked in here and blew the practice names up.
  await expect(page.locator(".practice-line strong").first()).toHaveCSS("font-size", "16px");
  await expect(page.getByRole("heading", { name: "Level 1" })).toBeVisible();
  // Edexcel Further Maths CP1 is the first exam on the built-in list: Wed 12 May 2027.
  await expect(page.getByTestId("exam-days")).toHaveText("28 days");

  // A focus session from the Cockpit's own controls adds to today and earns XP.
  await page.goto("/#/sanctuary");
  await page.clock.pauseAt(T.getTime() + 60_000);
  await page.getByRole("button", { name: "Start" }).click();
  await page.goto("/#/cockpit");
  await expect(page.getByRole("heading", { name: "Active session" })).toBeVisible();
  await page.clock.runFor(30 * 60_000);
  // XP counts while the session runs, not only once it ends.
  await expect(page.getByTestId("xp")).toHaveText("30");
  await expect(page.getByTestId("xp-today")).toHaveText("+30 today");
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("heading", { name: "Session paused" })).toBeVisible();
  await page.getByRole("button", { name: "End" }).click();
  await expect(page.getByRole("heading", { name: "No active session" })).toBeVisible();
  await expect(page.getByTestId("focus-today")).toHaveText("30m");
  await expect(page.getByTestId("xp")).toHaveText("30");
  await expect(page.getByTestId("xp-today")).toHaveText("+30 today");
  await expect(page.getByTestId("week")).toHaveText("30m");
});

test("today's schedule and the learning day show planned blocks", async ({ page }) => {
  await page.addInitScript(() => { window.open = (() => null) as typeof window.open; });
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  await page.getByRole("option", { name: /Chess/ }).click();
  await page.getByLabel("Start").fill("10:00");
  await page.getByRole("button", { name: "Save block" }).click();
  await expect(page.locator(".toast")).toContainText("saved");
  await page.goto("/#/cockpit");
  const strip = page.locator(".day-viewport");
  await expect(page.locator(".hours time")).toHaveCount(25);
  await strip.scrollIntoViewIfNeeded();
  await expect(page.locator(".now-mark")).toBeInViewport();
  await page.getByRole("button", { name: "Earlier hour" }).click();
  await strip.focus();
  await page.keyboard.press("Home");
  await expect(page.locator(".hours time").first()).toBeInViewport();
  await page.keyboard.press("End");
  await expect(page.locator(".hours time").last()).toBeInViewport();
  await page.getByRole("button", { name: "Now", exact: true }).click();
  await expect(page.locator(".now-mark")).toBeInViewport();
  await expect(page.getByLabel("Calendar")).toContainText("Chess");
  await expect(page.locator(".schedule li")).toContainText(["10:00ChessDone"]);
});

test("gym time on the timer is shown apart from study", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-01-12T10:00:00Z") });
  await page.goto("/#/sanctuary");
  for (const [name, minutes] of [["Gym", 65], ["Revision", 20]] as const) {
    await page.getByRole("button", { name: "Stopwatch" }).click();
    await page.getByRole("button", { name: new RegExp(`^${name}`) }).first().click();
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await expect(page.getByText("● Live")).toBeVisible();
    await page.clock.runFor(minutes * 60_000);
    await page.getByRole("button", { name: /Finish/ }).click();
    await expect(page.getByRole("button", { name: "Start", exact: true })).toBeVisible();
  }
  await expect(page.getByTestId("focus-today")).toHaveText("1h 25m");
  await page.goto("/#/cockpit");
  const summary = page.getByRole("region", { name: "Focus today" });
  await expect(summary).toContainText("Study20 min");
  await expect(summary).toContainText("Other65 min");
});

test("a study or practice block on now starts from Cockpit, for the time it has left", async ({ page }) => {
  await page.addInitScript(() => { window.open = (() => null) as typeof window.open; });
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  await page.getByRole("option", { name: /Chess/ }).click();
  await page.getByLabel("Start").fill("16:15");
  await page.getByRole("button", { name: "Save block" }).click();
  await expect(page.locator(".toast")).toContainText("saved");
  await page.goto("/#/cockpit");
  // Sanctuary has it chosen already, unless Dan came to choose something else.
  await page.goto("/#/sanctuary");
  await expect(page.locator(".activity-picker")).toHaveText("Activity · Chess");
  await page.goto("/#/cockpit");
  const bar = page.locator(".session-bar");
  await bar.getByRole("link", { name: "Choose an activity" }).click();
  await expect(page.locator(".activity-picker")).toHaveText("Choose a subject");
  await page.goto("/#/cockpit");
  await bar.getByRole("button", { name: "Start Chess, 13 min" }).click();
  await expect(bar).toContainText("Active session");
  await expect(bar).toContainText("/ 13 min");
  await bar.getByRole("button", { name: "End" }).click();
  await expect(bar.getByRole("button", { name: /^Start Chess/ })).toBeVisible();
});

test("a topic can be ticked as revised on Cockpit, and unticked", async ({ page }) => {
  await page.clock.install({ time: T });
  await page.goto("/#/cockpit");
  const academy = page.locator(".acad");
  const first = academy.getByRole("button", { name: /^Mark .* revised today$/ }).first();
  const topic = (await first.getAttribute("aria-label"))!.slice(5, -14);
  await first.click();
  await expect(academy).toContainText("Revised today");
  await expect(academy.getByRole("button", { name: `Mark ${topic} revised today` })).toHaveCount(0);
  await academy.getByRole("button", { name: `Undo: revised ${topic} today` }).click();
  await expect(academy.getByRole("button", { name: `Mark ${topic} revised today` })).toBeVisible();
  await expect(academy).not.toContainText("Revised today");
});
