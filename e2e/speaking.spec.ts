import { expect, test, type Page } from "@playwright/test";

// Playwright's stand-in microphone, so recording runs for real. ElevenLabs and Claude are stood in for.
test.use({ permissions: ["microphone"], launchOptions: { ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}), args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } });

const TALK = "So, um, I got my first map when I was six. It was a bus map of my town, um, and I knew every stop on it. That map taught me that somebody, uh, decides what matters. Every map leaves something out, and that is the point. So next time you open one, ask what is missing.";
const words = TALK.split(" ").map((w, i) => [w, i * 0.4, i * 0.4 + 0.3]);
const feedback = {
  marks: { opening: "strong", structure: "ok", clarity: "strong", story: "weak", ending: "strong" },
  good: [{ area: "opening", text: "You start with one real moment, so people want to know what happened next.", quote: "I got my first map when I was six." }],
  improve: [{ area: "story", text: "You say you knew every stop, but we never see you using the map. Add one thing you did with it.", quote: "I knew every stop on it", say: "I used to plan trips to places I had never been." }],
};

async function setup(page: Page) {
  const asked = { transcript: 0, feedback: [] as { title: string; goal: string }[] };
  const fail = { feedback: false };
  await page.route("**/api/speaking/transcript?*", (r) => { asked.transcript++; expect(r.request().headers()["content-type"]).toMatch(/^audio\//); return r.fulfill({ json: { words } }); });
  await page.route("**/api/speaking/feedback", (r) => { asked.feedback.push(r.request().postDataJSON()); return fail.feedback ? r.fulfill({ status: 402, json: { error: "Nexus has reached this month's £2 limit" } }) : r.fulfill({ json: { feedback } }); });
  await page.route("**/api/nexus/voice", (r) => r.fulfill({ json: { configured: true, credits: { used: 2000, limit: 40_000, resetsAt: null } } }));
  await page.goto("/#/skills?skill=speaking");
  return { asked, fail };
}
const dialog = (page: Page) => page.locator("dialog.sk-dialog");
async function record(page: Page, title: string) {
  await page.getByRole("button", { name: "Record a talk" }).click();
  await dialog(page).getByRole("button", { name: "Start recording" }).click();
  await expect(dialog(page).getByText(/Recording 0:0[1-9]/)).toBeVisible();
  await dialog(page).getByRole("button", { name: "Stop recording" }).click();
  await dialog(page).getByLabel("What was it about?").fill(title);
  await dialog(page).getByRole("button", { name: "6 out of 10" }).click();
}
async function tidy(page: Page, name: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  if (process.env.SKILLS_SHOTS) await page.screenshot({ path: `${process.env.SKILLS_SHOTS}/${test.info().project.name}-${name}.png`, fullPage: !name.includes("dialog") });
}

test("a recorded talk gets feedback in Dan's own words, and three show strengths and weaknesses", async ({ page }) => {
  const { asked } = await setup(page);
  await record(page, "My first map");
  await expect(dialog(page)).toContainText("sent to ElevenLabs");
  await expect(dialog(page)).toContainText(/up to \d+ voice credits, and you have 38,000 left/);
  await tidy(page, "record-dialog");
  await dialog(page).getByRole("button", { name: "Save and get feedback" }).click();

  const good = page.getByRole("region", { name: "What went well" }), improve = page.getByRole("region", { name: "What to improve" });
  await expect(good).toContainText("You start with one real moment");
  await expect(improve).toContainText("I used to plan trips to places I had never been.");
  await expect(improve).toContainText("3 fillers");
  await expect(improve.locator("mark").first()).toHaveText("um,");
  await expect(improve.getByRole("link", { name: "Practise it: step 6, Story" })).toBeVisible();
  await page.getByText("Show the transcript").click();
  await expect(page.locator(".tk-lines li")).toHaveCount(5);
  await tidy(page, "talk");

  // A moment plays from the real recording.
  await page.getByRole("button", { name: "Play from 0:00" }).first().click();
  await expect.poll(() => page.locator(".tk-audio").evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThan(0);

  // What to improve is the goal for the next one.
  await page.getByRole("link", { name: "Back to talks" }).click();
  await expect(page.getByText("2 more recordings to go.")).toBeVisible();

  // The radar is there from the first talk, opens on a weak area and explains the one pressed.
  const radar = page.getByRole("region", { name: "Speaking radar" });
  await expect(radar.locator(".ath-axis")).toHaveCount(8);
  await expect(radar.locator(".ath-axis[aria-pressed=true]")).toContainText("Weak");
  await radar.getByRole("button", { name: /^Opening/ }).click();
  await expect(radar.locator("[aria-live]")).toContainText("You start with one real moment");
  await radar.getByRole("button", { name: /^Story/ }).click();
  await expect(radar.getByRole("link", { name: "Practise it: step 6, Story" })).toBeVisible();
  await tidy(page, "radar");
  for (const title of ["The last bus", "Why maps lie"]) {
    await record(page, title);
    await dialog(page).getByRole("button", { name: "Save and get feedback" }).click();
    await expect(good).toBeVisible();
    await expect(good).toContainText("one real moment");
    await page.getByRole("link", { name: "Back to talks" }).click();
  }
  expect(asked.transcript).toBe(3);
  expect(asked.feedback.map((f) => f.goal)).toEqual(["", feedback.improve[0]!.text, feedback.improve[0]!.text]);
  await expect(page.getByRole("region", { name: "Strengths", exact: true })).toContainText("Strong in 3 of 3");
  await expect(page.getByRole("region", { name: "Weaknesses", exact: true })).toContainText("Storytelling");
  await tidy(page, "traits");

  // A talk's own page can be edited, and leads to the one before.
  await page.getByRole("link", { name: "See the feedback" }).click();
  await expect(page.getByRole("link", { name: "Newer talk" })).toHaveCount(0);
  await page.getByRole("button", { name: "Edit talk" }).click();
  await dialog(page).getByLabel("What was it about?").fill("Why all maps lie");
  await dialog(page).getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".sk-hero h3")).toHaveText("Why all maps lie");
  await page.getByRole("link", { name: "Older talk" }).click();
  await expect(page.locator(".sk-hero h3")).toHaveText("The last bus");
});

test("a failure keeps what was paid for, and a talk can be kept to this device", async ({ page }) => {
  const { asked, fail } = await setup(page);
  fail.feedback = true;
  await record(page, "Bees");
  await dialog(page).getByRole("button", { name: "Save and get feedback" }).click();
  await expect(page.getByRole("alert")).toContainText("£2 limit");
  await expect(page.getByRole("region", { name: "Counted from the recording" })).toContainText("3");
  await tidy(page, "failed");
  fail.feedback = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("region", { name: "What went well" })).toContainText("one real moment");
  expect(asked.transcript).toBe(1);

  await page.getByRole("link", { name: "Back to talks" }).click();
  await record(page, "Private");
  await dialog(page).getByLabel("Get feedback on this one").uncheck();
  await dialog(page).getByRole("button", { name: "Save talk" }).click();
  await expect(page.getByRole("heading", { name: "Get feedback on this talk." })).toBeVisible();
  await tidy(page, "not-asked");
  expect(asked.transcript).toBe(1);
});
