import { expect, test, type Page } from "@playwright/test";

// Wednesday 20 January 2027, 21:00 London, with made-up sessions.
const NOW = new Date("2027-01-20T21:00:00Z");
const DAY = 86_400_000;
const TODAY = Date.UTC(2027, 0, 20);
const at = (daysAgo: number, h: number, m = 0) => TODAY - daysAgo * DAY + (h * 60 + m) * 60_000;
const act = (n: number) => `00000000-0000-7000-8000-00000000000${n}`;

let n = 0;
const id = () => `01900000-0000-7000-8000-${String(++n).padStart(12, "0")}`;
type Rec = { id: string; kind: string; ref: string; deviceId: string; createdAt: number; body: unknown };
const rec = (kind: string, createdAt: number, body: unknown, ref: string): Rec => ({ id: id(), kind, ref, deviceId: "01900000-0000-7000-8000-ffffffffffff", createdAt, body });
function session(from: number, mins: number, subject: string | null, activityId = act(1)): Rec[] {
  const ref = id();
  return [
    rec("timer.event", from, { type: "start", at: from, activityId }, ref),
    rec("timer.event", from + mins * 60_000, { type: "finish", at: from + mins * 60_000 }, ref),
    ...(subject ? [rec("timer.subject", from, { subject }, ref)] : []),
  ];
}
const [MATHS, FURTHER, CS] = ["AQA Maths", "Edexcel Further Maths", "OCR Computer Science"] as const;
const many = (): Rec[] => [
  ...session(at(0, 9), 60, MATHS), ...session(at(0, 17), 45, null), ...session(at(1, 23), 120, CS), ...session(at(2, 16), 50, FURTHER),
  ...session(at(2, 18), 30, null, act(3)), ...session(at(2, 7), 60, null, act(5)),
  ...Array.from({ length: 150 }, (_, i) => session(at(i * 2 + 3, 8 + ((i * 5) % 11)), 30 + ((i * 25) % 90), [MATHS, FURTHER, CS][i % 3]!, act(i % 7 === 0 ? 2 : 1))).flat(),
];

async function seed(page: Page, records: Rec[]) {
  await page.clock.install({ time: NOW });
  await page.goto("/#/observatory");
  await expect(page.getByTestId("year-total")).toBeVisible();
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
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const panel = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
/** Pictures for the pull request: OBS_SHOTS=folder. */
async function shot(page: Page, name: string) {
  if (!process.env.OBS_SHOTS) return;
  await page.evaluate(() => { document.documentElement.dataset.motion = "reduced"; });
  await page.screenshot({ path: `${process.env.OBS_SHOTS}/${test.info().project.name}-${name}.png`, fullPage: true });
}

test("the graphs draw from the first session", async ({ page }) => {
  await seed(page, session(at(0, 9), 25, null));
  // On the first screen, beside what the comparisons still need.
  await expect(page.getByTestId("year-total")).toHaveText("1 active day · 25m");
  await shot(page, "g1-first-overview");
  await page.getByRole("link", { name: "All graphs" }).click();
  await expect(page.getByTestId("insights-total")).toContainText("25m across 1 session on 1 day");
  await expect(page.getByTestId("week-tracked")).toHaveText("25m");
  await expect(panel(page, "Timelines").getByRole("listitem").first()).toContainText("25m");
  await expect(panel(page, "Monthly development").getByRole("button", { name: "No subject" })).toBeVisible();
  expect(await fits(page)).toBe(true);
  await shot(page, "g2-first-graphs");

  // A past session can be given its subject.
  await page.getByLabel(/^Subject for Wed 20 Jan/).selectOption(CS);
  await expect(page.getByRole("list", { name: "Focus by share" })).toContainText(CS);
  await page.reload();
  await expect(page.getByLabel(/^Subject for Wed 20 Jan/)).toHaveValue(CS);
});

test("the graphs agree with each other over a year", async ({ page }) => {
  await seed(page, many());
  await page.goto("/#/observatory?tab=graphs");
  // This week: 1h + 45m today, 2h yesterday (all before 04:00), 50m + 30m chess on Monday, and an hour of gym.
  const week = panel(page, "Your 168-hour week");
  await expect(page.getByTestId("week-tracked")).toHaveText(/^6h 0?5m$/);
  await expect(week).toContainText("Other timed");
  await week.getByRole("button", { name: "By subject" }).click();
  await expect(week.getByRole("listitem").filter({ hasText: CS })).toContainText("2h");
  await expect(week.getByRole("listitem").filter({ hasText: "Chess" })).toContainText("30m");
  await week.getByRole("button", { name: "Table" }).click();
  await expect(week.getByRole("row", { name: /Still to come/ })).toBeVisible();
  await week.getByRole("button", { name: "Graph", exact: true }).click();

  const lines = panel(page, "Timelines");
  await expect(lines.getByRole("listitem").filter({ hasText: "Tue 19 Jan" })).toContainText("2h");
  await lines.getByRole("button", { name: "Month before" }).click();
  await expect(lines).toContainText("December 2026");
  await expect(lines.locator(".og-lines li")).toHaveCount(31);
  await lines.getByRole("button", { name: "Month after" }).click();

  await page.locator('[data-day="2027-01-19"]').click();
  await expect(panel(page, "Your year in focus")).toContainText("Tue 19 Jan · 2h");
  await panel(page, "Your year in focus").getByLabel("Year").selectOption("2026");
  await expect(page.locator('[data-day="2026-12-31"]')).toBeAttached();
  await panel(page, "Your year in focus").getByLabel("Year").selectOption("2027");

  const insights = panel(page, "Study insights");
  await insights.getByRole("button", { name: "All time" }).click();
  await expect(page.getByTestId("insights-total")).toContainText("155 sessions");
  await insights.getByRole("button", { name: "Show all 155 sessions" }).click();
  await expect(page.getByRole("list", { name: "Session log" }).getByRole("listitem")).toHaveCount(155);
  await insights.getByRole("button", { name: "Show fewer" }).click();
  await insights.getByRole("button", { name: "30 days" }).click();

  const months = panel(page, "Monthly development");
  await expect(months.locator("polyline")).toHaveCount(5);
  await months.getByRole("button", { name: MATHS }).click();
  await expect(months.locator("polyline")).toHaveCount(4);
  await months.getByRole("button", { name: MATHS }).click();
  await months.getByRole("button", { name: "24 months" }).click();
  expect(await fits(page)).toBe(true);
  await months.getByRole("button", { name: "12 months" }).click();
  expect(await fits(page)).toBe(true);
  await shot(page, "g3-graphs");
  await page.goto("/#/observatory");
  await shot(page, "g4-overview");
});

test("Sanctuary records the subject, or nothing when Dan skips it", async ({ page }) => {
  await page.goto("/#/sanctuary");
  const subjects = page.locator("#subjects");
  await subjects.getByRole("button", { name: "Further Maths", exact: true }).click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await expect(subjects.getByRole("button", { name: "Further Maths", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(await fits(page)).toBe(true);
  await shot(page, "g5-sanctuary");
  // It can be changed while the timer runs, and is still there after a reload.
  await subjects.getByRole("button", { name: "Computer Science", exact: true }).click();
  await expect(subjects.getByRole("button", { name: "Computer Science", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(subjects.getByRole("button", { name: "Computer Science", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(subjects.getByRole("button", { name: "Further Maths", exact: true })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  // Practice is picked in the same place, and a school subject takes over from it.
  const chess = subjects.getByRole("button", { name: "Chess", exact: true });
  await chess.click();
  await expect(chess).toHaveAttribute("aria-pressed", "true");
  await expect(subjects.getByRole("button", { name: "Computer Science", exact: true })).toHaveAttribute("aria-pressed", "false");
  await subjects.getByRole("button", { name: "Maths", exact: true }).click();
  await expect(chess).toHaveAttribute("aria-pressed", "false");
  await chess.click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByTestId("active-activity")).toHaveText("Chess");
  await expect(subjects.getByRole("button", { name: "Maths", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.goto("/#/observatory?tab=graphs");
  await expect(page.getByRole("list", { name: "Session log" }).getByRole("listitem")).toHaveCount(2);
  await expect(page.getByRole("list", { name: "Session log" })).toContainText("Chess");
});

test("time logged under Dan's own FM, M and CS is Further Maths, Maths and Computer Science (D-088)", async ({ page }) => {
  const own = (name: string, ref: string) => rec("activity.create", at(30, 9), { name, colour: "#111111", kind: "revision", defaultMin: 60 }, ref);
  const [fm, m, cs] = [id(), id(), id()] as [string, string, string];
  await seed(page, [own("CS", cs), own("FM", fm), own("M", m), ...session(at(0, 11, 4), 167, null, fm), ...session(at(0, 13, 52), 85, FURTHER, fm)]);
  await page.goto("/#/sanctuary");
  const list = page.locator("#subjects .subject-chips");
  await expect(list.getByRole("button", { name: "Further Maths", exact: true })).toContainText("252 min");
  for (const name of ["Maths", "Further Maths", "Computer Science", "Chess", "Piano"]) {
    await expect(page.locator("main").getByRole("button", { name, exact: true })).toHaveCount(1);
  }
  for (const name of ["FM", "M", "CS"]) await expect(list.getByRole("button", { name, exact: true })).toHaveCount(0);
  await expect(page.getByText("Working on")).toHaveCount(0);
  const recent = page.locator(".focus-side section").filter({ hasText: "Recent sessions" });
  await expect(recent.locator(".focus-row")).toHaveCount(2);
  await expect(recent).toContainText("Further Maths");
  await expect(recent).not.toContainText(/FM|· Further/);
  await shot(page, "g6-one-list");
  // The short name can't be made again, and the subjects themselves aren't edited.
  await page.getByRole("button", { name: "Add subject or activity" }).click();
  await page.getByLabel("Activity name").fill("FM");
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText("Further Maths is already in your activities.");
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Manage subjects and activities" }).click();
  await expect(list.getByRole("button", { name: "Edit Chess" })).toBeVisible();
  await expect(list.getByRole("button", { name: /Maths/ })).toHaveCount(0);
  // Chronos plans it as a subject.
  await page.goto("/#/chronos");
  const acts = page.getByRole("listbox", { name: "Activities" });
  await expect(acts.getByRole("option").filter({ hasText: "Further Maths" })).toHaveCount(1);
  await acts.getByRole("option").filter({ hasText: "Further Maths" }).click();
  await expect(page.locator(".selection h3")).toHaveText("Further Maths");
  await expect(page.locator(".selection").getByLabel("Subject", { exact: true })).toHaveCount(0);
  await shot(page, "g7-chronos");
});
