import { expect, test } from "@playwright/test";

// 16:32 London on Wed 14 April 2027 (BST).
const T = new Date("2027-04-14T15:32:00Z");
const slots = [
  { start: "08:00", end: "09:00", title: "Too late today", activity: "Piano" },
  { start: "18:00", end: "18:50", title: "Evening maths", activity: "Revision", subject: "AQA Maths", note: "No notes" },
  { start: "19:00", end: "19:30", title: "Dinner" },
  { start: "20:00", end: "20:40", title: "Kiln", activity: "Pottery" },
];
const file = {
  format: "entelechy-week", version: 1,
  activities: [{ name: "Pottery", colour: "#5ee0a8", kind: "practice", defaultMin: 60 }],
  days: [{ dow: 2, slots }, { dow: 3, slots: slots.slice(1) }],
};

test("a routine file loads, is edited, and is copied onto the plan once", async ({ page }) => {
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  const panel = page.locator(".week-template");
  await panel.getByLabel("Routine file").setInputFiles({ name: "routine.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
  await expect(page.locator(".toast")).toContainText("Weekly routine loaded: 2 days");
  await expect(panel.getByRole("tab", { name: "Wednesday" })).toHaveAttribute("aria-selected", "true");
  await expect(panel.getByTestId("routine-study")).toHaveText("Study 0 h 50 min on Wednesday · 1 h 40 min a week");

  // The week map shows each day's slots, and the button names the date it copies to.
  await expect(panel.getByRole("tab", { name: "Wednesday" }).locator(".plans")).toHaveCount(3);
  await expect(panel.getByRole("list", { name: "Hours a week" })).toContainText("Pottery");
  await panel.getByRole("tab", { name: "Monday" }).click();
  await expect(panel.getByRole("button", { name: /^Copy Mon,? 12 Apr$/ })).toBeDisabled();
  await expect(panel.getByText(/12 Apr has passed/)).toBeVisible();
  await panel.getByRole("tab", { name: "Wednesday" }).click();

  // An overlap is refused with the reason; a good edit is kept after a reload.
  await panel.getByRole("button", { name: /^Edit Dinner/ }).click();
  await panel.getByLabel("From").fill("18:30");
  await panel.getByRole("button", { name: "Save slot" }).click();
  await expect(panel.getByRole("alert")).toContainText("overlaps Evening maths");
  await panel.getByLabel("From").fill("18:55");
  await panel.getByRole("button", { name: "Save slot" }).click();
  await expect(panel.getByRole("button", { name: "Edit Dinner, 18:55 to 19:30" })).toBeVisible();
  await page.reload();
  await expect(panel.getByRole("button", { name: "Edit Dinner, 18:55 to 19:30" })).toBeVisible();

  // Only coming slots with an activity are planned; a second press adds nothing.
  await panel.getByRole("button", { name: /^Copy Wed,? 14 Apr$/ }).click();
  await expect(page.locator(".toast")).toContainText("2 blocks added from your routine.");
  await expect(page.getByRole("button", { name: /Revision · AQA Maths.*18:00 – 18:50/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Pottery.*20:00 – 20:40/ })).toBeVisible();
  const undo = (await page.getByRole("button", { name: "Undo", exact: true }).boundingBox())!;
  expect(undo.width, "Undo reads across, not one letter a line").toBeGreaterThan(undo.height);
  await panel.getByRole("button", { name: /^Copy Wed,? 14 Apr$/ }).click();
  await expect(page.locator(".toast")).toContainText("Nothing added. 2 left out");
  await panel.getByRole("button", { name: "Copy the rest of the week" }).click();
  await expect(page.locator(".toast")).toContainText("2 blocks added from your routine. 2 left out");
  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("button", { name: "Next day" }).click();
  await expect(panel.getByRole("tab", { name: "Thursday" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("track").getByRole("button", { name: /Pottery/ })).toHaveCount(0);
});

test("a file with a mistake changes nothing and says what is wrong", async ({ page }) => {
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  const panel = page.locator(".week-template");
  await panel.getByLabel("Routine file").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await expect(panel.getByRole("alert")).toHaveText("x.json is not a routine file. Choose the .json file made for your week.");
  await expect(panel.getByText("Your ideal week goes here.")).toBeVisible();
});
