import { expect, test, type Page } from "@playwright/test";
import { starterId, starterPlan } from "../shared/src/skill-plans";
import type { Skill } from "../shared/src/skills";

// Playwright's stand-in microphone, so recording runs for real.
test.use({ permissions: ["microphone"], launchOptions: { ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}), args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } });

// Wednesday 10 February 2027, 18:00 London, five weeks into made-up plans.
const NOW = new Date("2027-02-10T18:00:00Z");
const START = "2027-01-04";
const at = (week: number, day: number, h = 17) => Date.UTC(2027, 0, 4 + week * 7 + day, h);
const ACTIVITY: Record<Skill, string> = { chess: "3", piano: "4", electronics: "b", speaking: "c" };
let n = 0;
const id = () => `01900000-0000-7000-8000-${String(++n).padStart(12, "0")}`;
type Rec = { id: string; kind: string; ref: string; deviceId: string; createdAt: number; body: unknown };
const rec = (kind: string, createdAt: number, body: unknown, ref = id()): Rec => ({ id: id(), kind, ref, deviceId: "01900000-0000-7000-8000-ffffffffffff", createdAt, body });
function practice(skill: Skill, from: number, mins: number, step: number, note = ""): Rec[] {
  const ref = id(), end = from + mins * 60_000;
  return [rec("timer.event", from, { type: "start", at: from, activityId: `00000000-0000-7000-8000-00000000000${ACTIVITY[skill]}` }, ref),
    rec("skill.session", from, { skill, track: starterId(skill), step, note }, ref), rec("timer.event", end, { type: "finish", at: end }, ref)];
}
const plan = (skill: Skill, tests: [week: number, step: number, passed: boolean][]): Rec[] => [
  rec("track.set", at(0, 0, 8), starterPlan(skill, START), starterId(skill)), ...tests.map(([w, step, passed]) => rec("track.result", at(w, 5), { step, passed }, starterId(skill)))];
const MINS: Record<Skill, number[]> = { piano: [60, 45, 60, 60, 60, 30], chess: [20, 15, 20, 15, 20, 10], electronics: [80, 40, 80, 80, 40, 40], speaking: [10, 5, 10, 10, 10, 5] };
const project = (when: number, ref: string, title: string, stage: string, outcome: string, next: string, step: number) => rec("project.set", when, { title, stage, outcome, next, step }, ref);
const GATE = id(), BLINK = id();
const full = (): Rec[] => [
  ...plan("piano", [[0, 0, true], [1, 1, true], [2, 2, true], [3, 3, true], [4, 4, false]]), ...plan("chess", [[0, 0, true], [1, 1, false], [2, 1, true], [3, 2, true], [4, 3, true]]),
  ...plan("electronics", [[0, 0, true], [1, 1, true], [2, 2, true], [4, 3, true]]), ...plan("speaking", [[0, 0, true], [2, 1, true]]),
  ...(Object.keys(MINS) as Skill[]).flatMap((s, i) => MINS[s].flatMap((m, w) => practice(s, at(w, w === 5 ? 1 : 3, 12 + 2 * i), m, Math.min(w, 4), w === 5 && s === "piano" ? "Left hand late on bar 7" : ""))),
  rec("piece.set", at(0, 1), { title: "First waltz", from: "Practice book", bars: "s".repeat(16), focus: null, bpm: 90, cue: "" }),
  rec("piece.set", at(3, 1), { title: "Lantern song", from: "A made-up film", bars: "ssssskkssskkkssuuuuuuuuu", focus: [5, 8], bpm: 72, cue: "Listen for an even left hand in bar 7." }),
  ...[612, 640, 655, 648, 690, 702].map((rating, w) => rec("game.set", at(w, w === 5 ? 1 : 4), { on: new Date(at(w, w === 5 ? 1 : 4)).toISOString().slice(0, 10), platform: "Chess.com", control: "Rapid", rating, result: w % 2 ? "win" : "loss", mistake: ["Missed forks", "Loose pieces", "Missed forks", "", "Missed forks", "Missed pins"][w] })),
  rec("puzzles.set", at(5, 1), { on: "2027-02-09", solved: 14, tried: 20 }),
  project(at(0, 2), BLINK, "Blink", "passed", "Five full blinks in five seconds.", "A shorter delay means a faster blink.", 0),
  project(at(3, 2), GATE, "Auto gate", "building", "The servo sweeps cleanly.", "Read the distance sensor.", 3), project(at(4, 6), GATE, "Auto gate", "testing", "Opens at 10 cm but twitches near the edge.", "Open below 15 cm and close above 20 cm.", 4),
  ...([[0, "My week", 50, 4], [1, "Why I like maps", 75, 5], [2, "A good breakfast", 62, 5], [3, "How a lock works", 95, 6], [4, "The last bus home", 88, 7]] as const).map(([w, title, seconds, score]) =>
    rec("talk.set", at(w, 5), { title, on: new Date(at(w, 5)).toISOString().slice(0, 10), seconds, score, improve: "Pause after the main point.", line: "And that is when I noticed." })),
];

async function seed(page: Page, records: Rec[]) {
  await page.clock.install({ time: NOW });
  await page.goto("/#/skills");
  await expect(page.locator(".sk-card")).toHaveCount(5);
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
const go = async (page: Page, hash = "") => { await page.goto(`/#/skills${hash}`); await expect(page.locator(".skills .panel").first()).toBeVisible(); };
const dialog = (page: Page) => page.locator("dialog.sk-dialog");
const button = (page: Page, name: string | RegExp) => page.locator(".skills").getByRole("button", { name });
/** Nothing sticks out sideways, and no two buttons sit on each other. */
async function tidy(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".skills .panel")].filter((p) => p.scrollWidth > p.clientWidth + 1).map((p) => p.getAttribute("aria-label") ?? p.className))).toEqual([]);
}
/** Pictures for the pull request: SKILLS_SHOTS=folder. */
async function shot(page: Page, name: string) {
  await tidy(page);
  if (!process.env.SKILLS_SHOTS) return;
  await page.evaluate(() => { document.documentElement.dataset.motion = "reduced"; });
  await page.screenshot({ path: `${process.env.SKILLS_SHOTS}/${test.info().project.name}-${name}.png`, fullPage: true });
}

test("the first day has something to do on every page", async ({ page }) => {
  await page.goto("/#/skills");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Skills");
  await expect(page.getByText("No practice yet this week")).toBeVisible();
  await shot(page, "day1-home");
  await go(page, "?skill=piano");
  await expect(button(page, "Add first piece")).toBeVisible();
  await shot(page, "day1-piano");
  await go(page, "?skill=chess");
  await expect(button(page, "Log first rating")).toBeVisible();
  await shot(page, "day1-chess");
  await go(page, "?skill=electronics");
  await expect(button(page, "Create project")).toBeVisible();
  await shot(page, "day1-electronics");
  await go(page, "?skill=speaking");
  await expect(button(page, "Start 5 min practice")).toBeVisible();
  await shot(page, "day1-speaking");
  await go(page, "?skill=piano&view=practice");
  await shot(page, "day1-practice");
  await go(page, "?skill=piano&view=plan");
  await shot(page, "day1-setup");
  await button(page, "Use this plan").click();
  await expect(page.getByText("0 of 12 passed")).toBeVisible();
  await shot(page, "day1-plan");
});

test("a practice runs on the shared timer, keeps a note and logs the test", async ({ page }) => {
  await page.clock.install({ time: NOW });
  await go(page, "?skill=piano&view=plan");
  await button(page, "Use this plan").click();
  await button(page, "Start 30 min practice").click();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.clock.runFor(60_000);
  await button(page, "Pause practice").click();
  await expect(page.getByText("Paused", { exact: true }).first()).toBeVisible();
  // It is the same session everywhere.
  await page.goto("/#/sanctuary");
  await expect(page.getByRole("button", { name: /Resume/ }).first()).toBeVisible();
  await go(page, "?skill=chess&view=practice");
  await expect(page.getByText("You are practising piano.")).toBeVisible();
  await page.getByRole("link", { name: "Open the running timer" }).click();
  await button(page, "Resume practice").click();
  await expect(page.getByText("Remaining")).toBeVisible();
  await page.clock.runFor(120_000);
  await shot(page, "session");
  await button(page, "Finish early").click();
  await expect(page.getByRole("heading", { name: "Session complete" })).toBeVisible();
  await page.getByLabel("One sentence for next time (optional)").fill("Count aloud in bar 3");
  await button(page, "Save practice note").click();
  await expect(button(page, "Note saved")).toBeVisible();
  // Finishing is not passing: the test is asked for on its own.
  await button(page, "Log test result").click();
  await dialog(page).getByRole("button", { name: /Not yet/ }).click();
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await shot(page, "finish");
  await go(page, "?skill=piano&view=plan");
  await expect(page.getByText("0 of 12 passed")).toBeVisible();
  await expect(page.locator(".sk-weeks em")).toHaveText("Retry");
  await button(page, "Log test result").click();
  await dialog(page).getByRole("button", { name: /I passed/ }).click();
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("1 of 12 passed")).toBeVisible();
  await expect(page.getByText(/next step opens on 15 Feb/)).toBeVisible();
  await go(page, "?skill=piano&view=practice");
  await expect(page.getByText("“Count aloud in bar 3”")).toBeVisible();
});

test("five weeks in, every page shows where things stand", async ({ page }) => {
  await seed(page, full());
  await expect(page.locator(".sk-card").first()).toContainText("4 of 12 tests passed");
  await expect(page.locator(".sk-card").first()).toContainText("30m this week");
  await shot(page, "home");
  for (const s of ["piano", "chess", "electronics", "speaking"]) { await go(page, `?skill=${s}&view=plan`); await expect(page.getByText(/of 12 passed/)).toBeVisible(); await shot(page, `plan-${s}`); }
  await go(page, "?skill=piano&view=practice");
  await shot(page, "practice");
  await go(page, "?skill=piano");
  await expect(page.getByText("Shaky · Bars 11–13", { exact: false }).or(page.getByText(/Shaky · /))).toBeVisible();
  await expect(page.getByText("Slow down to 65 bpm, then try 72 bpm.")).toBeVisible();
  await button(page, "Open First waltz").click();
  await expect(page.locator(".sk-hero h3")).toHaveText("First waltz");
  await go(page, "?skill=chess");
  await expect(page.locator(".sk-hero")).toContainText("Up 90 points since 8 Jan.");
  await expect(page.getByText("Missed forks come up most often.")).toBeVisible();
  await expect(page.getByText("14 of 20 solved").first()).toBeVisible();
  await shot(page, "chess");
  await go(page, "?skill=speaking");
  await expect(page.locator(".sk-hero")).toContainText("Self-score 7/10");
  await shot(page, "speaking");
});

test("a piece keeps its bar labels, and two recordings can be compared", async ({ page }) => {
  await seed(page, full());
  await go(page, "?skill=piano");
  await button(page, "Edit bar labels").click();
  await button(page, "Bar 16, untried").click();
  await button(page, "Bar 16, shaky").click();
  await button(page, "Save bar labels").click();
  await expect(page.getByLabel("Bar 16, steady")).toBeVisible();
  for (const take of [1, 2]) {
    await button(page, "Record a take").first().click();
    await dialog(page).getByRole("button", { name: "Start recording" }).click();
    await expect(dialog(page).getByRole("button", { name: "Stop recording" })).toBeVisible();
    await page.waitForTimeout(1200);
    await dialog(page).getByRole("button", { name: "Stop recording" }).click();
    await dialog(page).getByRole("button", { name: "Save take" }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(button(page, `Play take ${take}`)).toBeVisible();
  }
  await expect(page.locator(".sk-wave i").first()).toBeAttached();
  await shot(page, "piano");
  await page.reload();
  await expect(button(page, "Play take 1")).toBeEnabled();
  await button(page, "Play take 1").click();
  page.once("dialog", (d) => void d.accept());
  await button(page, "Delete take 2").click();
  await expect(button(page, "Play take 2")).toHaveCount(0);
  await expect(page.getByText("Record these bars once more to compare the two.")).toBeVisible();
});

test("a chess result, a goal and puzzles can be logged and changed", async ({ page }) => {
  await go(page, "?skill=chess");
  await button(page, "Log first rating").click();
  await dialog(page).getByLabel("Your rating now").fill("812");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".sk-hero h3")).toHaveText("812 rapid rating");
  await button(page, "Set a goal").click();
  await dialog(page).getByLabel("The rating you are aiming for").fill("900");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".sk-hero")).toContainText("Your goal is 900.");
  await button(page, "Log game result").click();
  await shot(page, "chess-form");
  await dialog(page).getByRole("button", { name: "Loss" }).click();
  await dialog(page).getByRole("button", { name: "Save" }).click();
  // The mistake can be added after a review, straight from the panel that counts them.
  await button(page, "Tag your last game").click();
  await dialog(page).getByLabel("Your main mistake, if you reviewed it").selectOption("Missed forks");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".sk-counts")).toContainText("Missed forks");
  await expect(page.getByRole("button", { name: "Tag your last game" })).toHaveCount(0);
  await expect(page.locator(".sk-hero h3")).toHaveText("812 rapid rating");
  await button(page, "Log puzzle results").click();
  await dialog(page).getByLabel("How many you tried").fill("5");
  await dialog(page).getByLabel("How many you solved").fill("6");
  await expect(dialog(page).getByRole("button", { name: "Save" })).toBeDisabled();
  await dialog(page).getByLabel("How many you solved").fill("4");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "4 of 5 solved" })).toBeVisible();
  await button(page, /^Edit Loss/).click();
  page.once("dialog", (d) => void d.accept());
  await dialog(page).getByRole("button", { name: "Delete entry" }).click();
  await expect(page.locator(".sk-counts li")).toHaveCount(0);
});

test("a project works without a photo, keeps its log and takes one later", async ({ page }) => {
  await seed(page, full());
  await go(page, "?skill=electronics");
  await expect(page.locator(".sk-project")).toHaveCount(2);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
  await shot(page, "electronics");
  await page.getByLabel("Project photo").first().setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
  await expect(page.getByRole("img", { name: "Auto gate, 10 Feb" })).toBeVisible();
  await button(page, "Update project").click();
  await dialog(page).getByLabel("What happened? (optional)").fill("No twitching between 12 and 22 cm.");
  await dialog(page).getByLabel("Stage").selectOption({ label: "Test passed" });
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("No build on the bench.")).toBeVisible();
  await page.getByRole("link", { name: "Open project log" }).first().click();
  await expect(page.locator(".sk-log li")).toHaveCount(3);
  await expect(page.getByRole("img", { name: "Auto gate, 10 Feb" })).toBeVisible();
  await shot(page, "project");
});

test("a talk is logged from its rehearsal, with the time filled in", async ({ page }) => {
  await page.clock.install({ time: NOW });
  await go(page, "?skill=speaking");
  await button(page, "Start 5 min practice").click();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.clock.runFor(95_000);
  await button(page, "Finish early").click();
  await page.getByRole("link", { name: "Log this talk" }).click();
  await expect(dialog(page).getByLabel("Minutes")).toHaveValue("1");
  await dialog(page).getByLabel("What was it about?").fill("Why bridges hum");
  await dialog(page).getByRole("button", { name: "6 out of 10" }).click();
  await dialog(page).getByLabel("One thing to improve (optional)").fill("Finish on the key fact.");
  await shot(page, "talk-form");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".sk-hero h3")).toHaveText("Why bridges hum");
  await expect(page.getByRole("heading", { name: "Finish on the key fact." })).toBeVisible();
  await expect(page).not.toHaveURL(/log=/);
});
