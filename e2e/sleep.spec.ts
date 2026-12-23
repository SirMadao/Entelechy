import { expect, test, type Page } from "@playwright/test";

const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
async function shot(page: Page, name: string) {
  if (!process.env.HEALTH_SHOTS) return;
  const skip = page.getByRole("button", { name: "Skip" });
  if (await skip.isVisible()) await skip.click();
  await page.evaluate(() => { document.documentElement.dataset.motion = "reduced"; });
  await page.screenshot({ path: `${process.env.HEALTH_SHOTS}/${test.info().project.name}-${name}.png` });
}

test("one tap to sleep, one to wake, and it reaches Observatory (D-086)", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-01-19T23:10:00Z") });
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Sleep", exact: true });
  await expect(bar).toContainText("No sleep logged yet");
  await bar.getByRole("button", { name: "Going to sleep" }).click();
  await expect(page.getByTestId("sleep-now")).toHaveText("Asleep since 23:10");
  await page.clock.setSystemTime(new Date("2027-01-20T07:00:00Z"));
  await page.reload();
  expect(await fits(page)).toBe(true);
  await bar.scrollIntoViewIfNeeded();
  await shot(page, "asleep");
  await bar.getByRole("button", { name: "I’m awake" }).click();
  await expect(page.getByTestId("sleep-now")).toHaveText("7h 50m asleep");
  await expect(bar).toContainText("Last night · 23:10 – 07:00");
  await shot(page, "awake");

  await page.goto("/#/observatory?tab=graphs");
  const week = page.getByRole("region", { name: "Your 168-hour week", exact: true });
  await expect(week.getByRole("listitem").filter({ hasText: "Sleep" })).toContainText("7h 50m");
  await page.goto("/#/observatory?tab=body");
  await expect(page.getByTestId("sleep-mean")).toHaveText("You slept 7h 50m on the one night logged.");
  await page.getByTestId("sleep-mean").scrollIntoViewIfNeeded();
  await shot(page, "body");
});

test("forgotten taps can be put right", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-01-19T23:10:00Z") });
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Sleep", exact: true });
  await bar.getByRole("button", { name: "Going to sleep" }).click();
  await expect(page.getByTestId("sleep-now")).toHaveText("Asleep since 23:10");
  // The wake-up tap never came.
  await page.clock.setSystemTime(new Date("2027-01-20T18:00:00Z"));
  await page.reload();
  await expect(page.getByTestId("sleep-now")).toHaveText("When did you wake up?");
  await bar.getByRole("button", { name: "Set wake time" }).click();
  const editor = page.getByRole("dialog", { name: "Edit sleep" });
  await expect(editor.getByLabel("Day you woke up")).toHaveValue("2027-01-20");
  await expect(editor.getByLabel("Fell asleep")).toHaveValue("23:10");
  await editor.getByLabel("Woke up", { exact: true }).fill("06:40");
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(editor.getByRole("listitem")).toContainText("23:10 – 06:40 · 7h 30m");

  // Neither tap happened the night before, and a clash is refused.
  await editor.getByRole("button", { name: "Add a sleep" }).click();
  await editor.getByLabel("Fell asleep").fill("22:30");
  await editor.getByLabel("Woke up", { exact: true }).fill("06:00");
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(editor.getByRole("alert")).toContainText("overlaps");
  await editor.getByLabel("Day you woke up").fill("2027-01-19");
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(editor.getByRole("listitem")).toHaveCount(2);
  expect(await fits(page)).toBe(true);
  await shot(page, "editor");
  await editor.getByRole("button", { name: /^Edit Tue 19 Jan/ }).click();
  await editor.getByRole("button", { name: "Delete" }).click();
  await expect(editor.getByRole("listitem")).toHaveCount(1);
  await editor.getByRole("button", { name: "Close" }).click();
  await expect(page.getByTestId("sleep-now")).toHaveText("7h 30m asleep");
});
