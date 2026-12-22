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
