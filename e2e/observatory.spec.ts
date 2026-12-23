import { expect, test, type Page } from "@playwright/test";

// Sunday 17 January 2027, 21:00 London, with four weeks of made-up records.
const NOW = new Date("2027-01-17T21:00:00Z");
const MON = Date.UTC(2027, 0, 11);
const at = (day: number, h: number, m = 0) => MON + ((day * 24 + h) * 60 + m) * 60_000;
const REVISION = "00000000-0000-7000-8000-000000000001";

let n = 0;
const id = () => `01900000-0000-7000-8000-${String(++n).padStart(12, "0")}`;
type Rec = { id: string; kind: string; ref: string; deviceId: string; createdAt: number; body: unknown };
const rec = (kind: string, createdAt: number, body: unknown, ref = id()): Rec => ({ id: id(), kind, ref, deviceId: "01900000-0000-7000-8000-ffffffffffff", createdAt, body });
function focus(from: number, mins: number): Rec[] {
  const ref = id();
  return [
    rec("timer.event", from, { type: "start", at: from, activityId: REVISION }, ref),
    rec("timer.event", from + mins * 60_000, { type: "finish", at: from + mins * 60_000 }, ref),
  ];
}
const block = (start: number, mins: number, subject: string) => rec("block.create", start - 86_400_000, { activityId: REVISION, subject, start, end: start + mins * 60_000 });
const SUBJECTS = ["AQA Maths", "Edexcel Further Maths", "OCR Computer Science"];
function paper(series: string, satOn: string, marks: Record<string, number>): Rec[] {
  const ref = id(), attempt = id(), when = Date.parse(`${satOn}T12:00:00Z`);
  return [
    rec("paper.create", when, { subject: "aqa-7357", component: "P1", series, parts: [
      { label: "1", marks: 30, topics: ["H1"] }, { label: "2", marks: 25, topics: ["B1"] }, { label: "3", marks: 25, topics: ["E1"] }, { label: "4", marks: 20, topics: ["G1"] },
    ] }, ref),
    rec("attempt.create", when, { paperId: ref, condition: "timed", satOn }, attempt),
    rec("attempt.marks", when, { marks }, attempt),
  ];
}
const full = (): Rec[] => [
  ...paper("June 2019", "2026-12-20", { "1": 14, "2": 15, "3": 16, "4": 17 }), ...paper("Nov 2020", "2026-12-27", { "1": 17, "2": 16, "3": 19, "4": 17 }),
  ...paper("June 2022", "2027-01-10", { "1": 18, "2": 18, "3": 20, "4": 17 }), ...paper("June 2023", "2027-01-17", { "1": 20, "2": 21, "3": 22, "4": 18 }),
  ...[60, 45, 60, 30, 45, 90, 30].flatMap((m, d) => [...focus(at(d, 8), m), block(at(d, 8), 60, SUBJECTS[d % 3]!)]),
  ...[60, 30, 90, 45, 45].flatMap((m, d) => [...focus(at(d, 18), m), block(at(d, 18), 60, SUBJECTS[(d + 1) % 3]!)]),
  ...[-9, -8, -7, -6, -5, -4, -3, -2].flatMap((d) => focus(at(d, 18), d % 2 ? 60 : 100)),
  ...[-9, -7, -5, -3, 1, 4].map((d) => rec("workout.create", at(d, 6, 30), { at: at(d, 6, 30), title: "Upper body A · push and pull", exercises: [{ name: "Press-up", sets: [{ reps: 12 }] }] })),
  rec("match.create", at(6, 11), { at: at(6, 11), opponent: "Rovers", minutes: 80, goals: 1, assists: 0 }),
  rec("result.create", at(3, 15), { testId: "00000000-0000-7000-8000-000000000207", at: at(3, 15), value: 1400 }),
  ...[0, 2, 3, 4, 5, 6].map((d) => rec("stretch.done", at(d, 10), { kind: "morning", at: at(d, 10) })),
];

async function open(page: Page, records: Rec[]) {
  await page.clock.install({ time: NOW });
  await page.goto("/#/observatory");
  await expect(page.getByRole("heading", { name: "Not enough data yet" })).toBeVisible();
  await page.evaluate((rows) => new Promise<void>((done, fail) => {
    const req = indexedDB.open("entelechy");
    req.onerror = () => fail(req.error);
    req.onsuccess = () => {
      const tx = req.result.transaction("records", "readwrite");
      for (const r of rows) tx.objectStore("records").put(r);
      tx.oncomplete = () => { req.result.close(); done(); };
      tx.onerror = () => fail(tx.error);
    };
  }), records);
  await page.reload();
}
async function show(page: Page, tab: string) {
  await expect(page.locator(".obs-top")).toBeVisible();
  const picker = page.getByRole("combobox", { name: "Screen" });
  if (await picker.isVisible()) await picker.selectOption(tab);
  else await page.getByRole("navigation", { name: "Observatory" }).getByRole("link", { name: tab }).click();
}
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
/** Pictures for the pull request: OBS_SHOTS=folder. */
async function shot(page: Page, name: string) {
  if (!process.env.OBS_SHOTS) return;
  await page.evaluate(() => { document.documentElement.dataset.motion = "reduced"; });
  await page.screenshot({ path: `${process.env.OBS_SHOTS}/${test.info().project.name}-${name}.png`, fullPage: true });
}

test("each screen shows the pattern and the evidence behind it", async ({ page }) => {
  await open(page, full());
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Observatory");
  await expect(page.getByText("You lost the most marks on integration.")).toBeVisible();
  await expect(page.getByText("You logged the most focus time from 8 to 10 am.")).toBeVisible();
  await expect(page.getByText(/less study on training days/)).toBeVisible();
  expect(await fits(page)).toBe(true);
  await shot(page, "1-overview");

  await show(page, "Study");
  await expect(page.getByTestId("marks-lost")).toHaveText("77");
  await expect(page.getByRole("region", { name: "Past paper scores" })).toContainText("+8 points since 10 Jan");
  await expect(page.getByRole("region", { name: "Revision by subject" })).toContainText("AQA Maths");
  expect(await fits(page)).toBe(true);
  await shot(page, "2-study");
  await page.getByRole("combobox", { name: "Exam paper" }).selectOption("ocr-h446/P1");
  await expect(page.getByRole("region", { name: "Marks lost by topic" })).toContainText("0 of 3 papers");

  await show(page, "Focus");
  await expect(page.getByTestId("focus-actual")).toHaveText("10h 30m");
  await expect(page.getByTestId("focus-planned")).toHaveText("12h");
  // Columns are labelled in hours and minutes like every other total, not in decimals.
  for (const label of await page.locator(".obs-columns li b").allTextContents()) expect(label).toMatch(/^(0|\d+m|\d+h(\d\d)?)$/);
  expect(await fits(page)).toBe(true);
  await shot(page, "3-focus");

  await show(page, "Body");
  await expect(page.getByTestId("training-days")).toHaveText("4");
  expect(await fits(page)).toBe(true);
  await shot(page, "4-body");

  // The browser's back button returns to the screen before.
  await page.goBack();
  await expect(page.getByTestId("focus-actual")).toBeVisible();
});

test("the weekly review drafts next week, and Chronos saves only what Dan chooses", async ({ page }) => {
  await open(page, full());
  await show(page, "Weekly review");
  await expect(page.getByText("Your Paper 1 score rose from 73% to 81% this week.")).toBeVisible();
  const plan = page.getByRole("region", { name: "My plan for next week" });
  await expect(plan.getByRole("listitem")).toHaveCount(3);
  expect(await fits(page)).toBe(true);
  await shot(page, "5-review");

  await plan.getByRole("button", { name: "Edit plan" }).click();
  await plan.getByLabel(/^Start for Retry/).fill("17:30");
  await plan.getByRole("button", { name: /^Remove Revise/ }).click();
  expect(await fits(page)).toBe(true);
  await plan.getByRole("link", { name: /Review in Chronos/ }).click();

  const ideas = page.getByRole("region", { name: "Suggested by Observatory" });
  await expect(ideas.getByRole("listitem")).toHaveCount(2);
  expect(await fits(page)).toBe(true);
  await ideas.getByRole("button", { name: /Retry the integration questions/ }).click();
  await expect(page.getByTestId("day")).toContainText("18 Jan");
  await expect(page.getByLabel("Start", { exact: true })).toHaveValue("17:30");
  await shot(page, "6-chronos");
  await page.getByRole("button", { name: "Save block" }).click();
  await expect(ideas.getByRole("listitem")).toHaveCount(1);
  await expect(page.locator(".axis .block", { hasText: "Revision · AQA Maths" })).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("day")).toBeVisible();
  await expect(ideas).toHaveCount(0);
});

test("thin records say what is missing instead of guessing", async ({ page }) => {
  await open(page, [...paper("June 2023", "2027-01-12", { "1": 20, "2": 15, "3": 15, "4": 14 }), ...focus(at(1, 18), 60), ...focus(at(2, 18), 30)]);
  await expect(page.getByText("1 of 3 papers")).toBeVisible();
  await expect(page.getByText("2 of 5 days")).toBeVisible();
  await shot(page, "7-early-overview");
  await show(page, "Study");
  await expect(page.getByText("Paper 1 · 64%. A second comparable score will start the line.")).toBeVisible();
  await shot(page, "8-early-study");
  await show(page, "Focus");
  await expect(page.getByText("1h 30m logged")).toBeVisible();
  await show(page, "Weekly review");
  await expect(page.getByText("There is no plan to compare with your 1h 30m of focus.")).toBeVisible();
  expect(await fits(page)).toBe(true);
  await shot(page, "9-early-review");
});

test("a past week is not called this week, and gym time is left out of both focus totals", async ({ page }) => {
  const gym = focus(at(2, 7), 60).map((r) => (r.kind === "timer.event" && "activityId" in (r.body as object) ? { ...r, body: { ...(r.body as object), activityId: "00000000-0000-7000-8000-000000000005" } } : r));
  await open(page, [...full(), ...gym]);
  await show(page, "Weekly review");
  await expect(page.getByTestId("review-focus")).toHaveText("10h 30m");
  await expect(page.getByText("10h 30m actual")).toBeVisible();
  await expect(page.getByText("1h 00m more on the timer for gym, reading and other activities.")).toBeVisible();
  await page.getByRole("button", { name: "Week before" }).click();
  await expect(page.getByText(/score rose from .* that week\./)).toBeVisible();
  await show(page, "Focus");
  await expect(page.getByRole("heading", { name: "That week’s plan" })).toBeVisible();
  await expect(page.getByText(/this week/i)).toHaveCount(0);
});

test("Cockpit does not scroll sideways once the XP bar fills", async ({ page }) => {
  await open(page, full());
  await page.goto("/#/cockpit");
  await expect(page.getByRole("meter", { name: "XP to the next level" })).toBeVisible();
  // Panels off screen are paused, so the bar only fills once it can be seen.
  await page.getByRole("meter", { name: "XP to the next level" }).scrollIntoViewIfNeeded();
  // Any fill, whatever the records come to.
  await page.evaluate(() => document.querySelector<HTMLElement>(".charge")!.style.setProperty("--at", "0.95"));
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a instanceof CSSAnimation && a.animationName === "machine-charge").map((a) => a.finished)));
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});
