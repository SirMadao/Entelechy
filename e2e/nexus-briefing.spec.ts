import { expect, test, type Page } from "@playwright/test";

const T = new Date("2026-12-17T08:00:00Z");
const maths = { title: "Maths", start: Date.parse("2026-12-17T13:40:00Z"), end: Date.parse("2026-12-17T14:40:00Z"), allDay: false, blockId: null };

/** Records what is spoken instead of playing it. */
async function voice(page: Page) {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { spoken });
    Object.defineProperty(window, "speechSynthesis", { value: {
      getVoices: () => [{ name: "Test", lang: "en-GB", localService: true }], cancel() {}, addEventListener() {}, removeEventListener() {},
      speak(u: SpeechSynthesisUtterance) { spoken.push(u.text); setTimeout(() => u.onend?.({} as SpeechSynthesisEvent), 0); },
    } });
    Object.defineProperty(SpeechSynthesisUtterance.prototype, "voice", { set() {}, get: () => null });
    class Speech { onend?: () => void; start() {} abort() { this.onend?.(); } stop() { this.onend?.(); } }
    Object.assign(window, { SpeechRecognition: Speech, webkitSpeechRecognition: Speech });
  });
}
const spoken = (page: Page) => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken);

test("Nexus opens the day once, shown silently until asked to read it", async ({ page }) => {
  await voice(page);
  await page.route("**/api/nexus/calendar", (r) => r.fulfill({ json: { events: [maths] } }));
  await page.clock.install({ time: T });
  await page.goto("/#/sanctuary");
  await page.clock.runFor(4000);
  const card = page.getByRole("complementary", { name: "Nexus briefing" });
  await expect(card).toContainText("Good morning, Daniel. You've got Maths at 1:40.");
  expect(await spoken(page)).toEqual([]);
  await card.getByRole("button", { name: "Read aloud" }).click();
  await expect.poll(() => spoken(page)).toEqual(["Good morning, Daniel. You've got Maths at 1:40."]);
  await card.getByRole("button", { name: "Dismiss briefing" }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await page.clock.runFor(4000);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(card).toHaveCount(0);
});

test("Briefings can be switched off", async ({ page }) => {
  await page.route("**/api/nexus/calendar", (r) => r.fulfill({ json: { events: [maths] } }));
  await page.clock.install({ time: T });
  await page.goto("/#/device");
  await page.getByLabel("Briefings").selectOption("off");
  await page.clock.runFor(130_000);
  await expect(page.getByRole("complementary", { name: "Nexus briefing" })).toHaveCount(0);
});

test("An AI reply is spoken sentence by sentence, and a known question never reaches the AI", async ({ page }) => {
  await voice(page);
  let asked = 0;
  await page.route("**/api/nexus/calendar", (r) => r.fulfill({ json: { events: [] } }));
  await page.route("**/api/nexus/command", (r) => {
    asked++;
    const done = { reply: "Steady, sir. Two papers.", tools: [], source: { provider: "Anthropic", model: "Claude Sonnet 5.5" }, costPence: 1, spentPence: 4, capPence: 200 };
    return r.fulfill({ contentType: "application/x-ndjson", body: `{"text":"Steady, sir. Two papers."}\n{"textEnd":true}\n${JSON.stringify({ done })}\n` });
  });
  await page.goto("/#/nexus?said=how%20am%20I%20doing%20this%20week");
  await expect.poll(() => spoken(page)).toEqual(["Steady, sir.", "Two papers."]);
  await page.goto("/#/nexus?said=that%27s%20all");
  await expect.poll(async () => (await spoken(page)).at(-1)).toBe("Very good, sir.");
  expect(asked).toBe(1);
});

test("Nexus answers study and Skills questions on the device, and follows a conversation", async ({ page }) => {
  await voice(page);
  const sent: { said: string; history?: { said: string; reply: string }[]; context: { skills?: unknown[] } }[] = [];
  const start = Date.now() + 24 * 3_600_000;
  const work = { title: "Work", start, end: start + 3_600_000, allDay: false, blockId: null };
  await page.route("**/api/nexus/calendar", (r) => r.fulfill({ json: { events: [work] } }));
  await page.route("**/api/nexus/command", (r) => {
    sent.push(r.request().postDataJSON());
    const done = { reply: "Quite so, sir.", tools: [], source: { provider: "Anthropic", model: "Claude Sonnet 5.5" }, costPence: 1, spentPence: 4, capPence: 200 };
    return r.fulfill({ contentType: "application/x-ndjson", body: `{"text":"Quite so, sir."}\n{"textEnd":true}\n${JSON.stringify({ done })}\n` });
  });
  const ask = async (said: string, answer: RegExp) => {
    await page.goto(`/#/nexus?said=${encodeURIComponent(said)}`);
    await expect.poll(async () => (await spoken(page)).at(-1)).toMatch(answer);
  };
  await ask("how much maths did I do this week?", /^No Maths on the timer this week yet, sir\.$/);
  await ask("and last week?", /^No Maths on the timer last week, sir\.$/);
  await ask("how's my chess going?", /no plan for chess yet/);
  await ask("what have I got today?", /today|Today/);
  await ask("and tomorrow?", /^Tomorrow: Work at /);
  expect(sent).toHaveLength(0);
  await ask("why is that?", /^Quite so, sir\.$/);
  expect(sent).toHaveLength(1);
  expect(sent[0]!.history!.map((t) => t.said)).toEqual(["how's my chess going?", "what have I got today?", "and tomorrow?"]);
  expect(sent[0]!.context.skills).toEqual([]);
});

test("Everyday actions happen at once by voice, and yes confirms a proposal, without the AI", async ({ page }) => {
  await voice(page);
  let asked = 0;
  await page.route("**/api/nexus/calendar", (r) => r.fulfill({ json: { events: [] } }));
  await page.route("**/api/nexus/command", (r) => { asked++; return r.fulfill({ status: 500, json: { error: "no" } }); });
  const ask = async (said: string, answer: string) => {
    await page.goto(`/#/nexus?said=${encodeURIComponent(said)}`);
    await expect.poll(async () => (await spoken(page)).at(-1)).toBe(answer);
  };
  await page.goto("/#/cockpit");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await ask("add milk to my list", "Milk, on today's list, sir.");
  await ask("what's on my list?", "One left on today's list, sir: Milk.");
  await ask("log 3 sets of 15 push-ups", "Three sets of 15 push-ups, ready to confirm, sir.");
  await ask("yes", "Saved, sir.");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await ask("undo that", "Undone, sir.");
  await ask("I'm going to sleep", "Sleep well, sir.");
  await ask("undo that", "The sleep button is off again, sir.");
  await ask("start chess for 30 minutes", "Chess, 30 minutes, starting now, sir.");
  // Nothing left to say or confirm, so Nexus puts itself away.
  await expect(page.getByRole("dialog", { name: "Nexus" })).toBeHidden();
  await expect(page.locator(".todos-today")).toContainText("Milk");
  await page.goto("/#/sanctuary");
  await expect(page.getByTestId("active-activity")).toHaveText("Chess");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  expect(asked).toBe(0);
});

test("A yes that comes the instant Nexus speaks still answers the proposal", async ({ page }) => {
  await voice(page);
  let asked = 0;
  await page.route("**/api/nexus/command", (r) => { asked++; return r.fulfill({ status: 500, json: { error: "no" } }); });
  await page.addInitScript(() => {
    const speak = speechSynthesis.speak;
    speechSynthesis.speak = (u) => {
      speak(u);
      if (!u.text.startsWith("Three sets")) return;
      history.replaceState(null, "", "#/nexus?said=yes");
      window.dispatchEvent(new Event("hashchange")); // at once, before the page can draw again
    };
  });
  await page.goto("/#/cockpit");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/#/nexus?said=add milk to my list"); // settles which voice is in use, so the next line starts without a wait
  await expect.poll(async () => (await spoken(page)).at(-1)).toBe("Milk, on today's list, sir.");
  await page.goto("/#/nexus?said=log 3 sets of 15 push-ups");
  await expect.poll(async () => (await spoken(page)).at(-1)).toBe("Saved, sir.");
  expect(asked).toBe(0);
});
