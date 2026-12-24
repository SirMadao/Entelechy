import { expect, test, type Page } from "@playwright/test";

// The Sunday review: 18:30 London on 17 January 2027.
const NOW = new Date("2027-01-17T18:30:00Z");
const MON = Date.UTC(2027, 0, 11);
const at = (day: number, h: number, m = 0) => MON + ((day * 24 + h) * 60 + m) * 60_000;
const REVISION = "00000000-0000-7000-8000-000000000001";
const CHESS = "00000000-0000-7000-8000-000000000003";

let n = 0;
const id = () => `01900000-0000-7000-8000-${String(++n).padStart(12, "0")}`;
type Rec = { id: string; kind: string; ref: string; deviceId: string; createdAt: number; body: unknown };
const device = "01900000-0000-7000-8000-ffffffffffff";
const rec = (kind: string, createdAt: number, body: unknown, ref = id()): Rec => ({ id: id(), kind, ref, deviceId: device, createdAt, body });
function focus(from: number, mins: number, activityId = REVISION): Rec[] {
  const ref = id();
  return [
    rec("timer.event", from, { type: "start", at: from, activityId }, ref),
    rec("timer.event", from + mins * 60_000, { type: "finish", at: from + mins * 60_000 }, ref),
  ];
}
const block = (start: number, mins: number, activityId = REVISION, subject: string | null = "AQA Maths") =>
  rec("block.create", at(-1, 12), { activityId, subject, start, end: start + mins * 60_000 });

const week = (): Rec[] => [
  ...focus(at(-7, 18), 40), ...focus(at(0, 18), 50), ...focus(at(1, 18), 20), ...focus(at(2, 18), 95), ...focus(at(4, 9), 120), ...focus(at(4, 20), 30, CHESS), ...focus(at(6, 9), 60),
  block(at(0, 18), 50), block(at(1, 18), 50), block(at(3, 18), 50), block(at(3, 12), 30, CHESS, null), block(at(6, 20), 50),
  ...[0, 1, 2, 4, 5, 6].map((d) => rec("stretch.done", at(d, 6), { kind: "morning", at: at(d, 6) })),
  ...[0, 1, 2, 3, 4, 5].map((d) => rec("stretch.done", at(d, 21), { kind: "night", at: at(d, 21) })),
  rec("workout.create", at(1, 6, 30), { at: at(1, 6, 30), title: "Upper body A · push and pull", exercises: [{ name: "Press-up", sets: [{ reps: 12 }] }], minutes: 20 }),
  rec("workout.create", at(3, 7), { at: at(3, 7), title: "Legs · strength, knees and hips", exercises: [{ name: "Split squat", sets: [{ reps: 10 }] }], minutes: 50 }),
  rec("todo.create", at(0, 8), { title: "Finish the coursework write-up", list: "week", on: "2027-01-11" }),
  rec("revision.tick", at(2, 19), { subject: "aqa-7357", topic: "E6", on: "2027-01-13" }),
];

async function seed(page: Page, records: Rec[]) {
  await page.clock.install({ time: NOW });
  await page.goto("/#/review");
  await expect(page.getByTestId("review-focus")).toHaveText("0m");
  await page.evaluate((rows) => new Promise<void>((done, fail) => {
    const open = indexedDB.open("entelechy");
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction("records", "readwrite");
      for (const r of rows) tx.objectStore("records").put(r);
      tx.oncomplete = () => { open.result.close(); done(); };
      tx.onerror = () => fail(tx.error);
    };
  }), records);
  await page.reload();
}

test("the Sunday review shows the week's work, streaks and what slipped", async ({ page }) => {
  await seed(page, week());
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Observatory");
  await expect(page.locator(".obs-week")).toContainText("11–17 Jan 2027");
  await expect(page.getByTestId("review-focus")).toHaveText("6h 15m");
  await expect(page.locator(".rv-summary")).toContainText("5h 35m more than this time last week");
  await expect(page.getByTestId("review-plan")).toHaveText("1 of 4");
  await expect(page.getByTestId("review-training")).toHaveText("2 of 6");

  const slipped = page.locator(".rv-slipped");
  await expect(slipped).toContainText("Tue 18:00 (20 of 50 min), Thu 18:00");
  await expect(slipped).toContainText("Finish the coursework write-up");
  await expect(slipped.getByRole("link", { name: /Morning stretch/ })).toContainText("Thu");
  await expect(page.locator(".rv-streak").first()).toContainText("3 days");

  // Nothing spills over the side, on a phone or a PC.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.getByRole("button", { name: "Week before" }).click();
  await expect(page.getByTestId("review-focus")).toHaveText("40m");
  await page.getByRole("button", { name: "Week after" }).click();
  await expect(page.getByRole("button", { name: "Week after" })).toBeDisabled();
  await expect(page.getByTestId("review-focus")).toHaveText("6h 15m");
});

test("the Cockpit's week opens the review", async ({ page }) => {
  await page.clock.setFixedTime(MON + 9 * 3_600_000); // a Monday, before any workout can slip
  await page.goto("/#/cockpit");
  await page.locator(".cockpit .week").getByRole("link", { name: /Weekly review/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Observatory");
  await expect(page.getByText("Nothing slipped so far.")).toBeVisible();
});
