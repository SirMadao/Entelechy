import { expect, test, type Page } from "@playwright/test";

/** `seconds` of quiet tone as WAV, which the browser really plays. */
function tone(seconds: number): Buffer {
  const n = Math.round(8000 * seconds), b = Buffer.alloc(44 + n, 128);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write("data", 36); b.writeUInt32LE(n, 40);
  return b;
}

/** An on-device microphone that hears what `say` sends, one session at a time like the browser's. */
async function setup(page: Page, seconds = 0.4, hey = true) {
  await page.addInitScript(() => {
    let live: Speech | null = null;
    class Speech {
      static async available() { return "available"; }
      continuous = false; processLocally = false;
      heard: unknown[] = []; // one session's results add up, as in the browser
      onresult?: (e: unknown) => void; onend?: () => void; onerror?: (e: unknown) => void;
      start() {
        if (live) { setTimeout(() => { this.onerror?.({ error: "aborted" }); this.onend?.(); }); return; } // busy
        live = this;
      }
      stop() { this.abort(); }
      abort() { setTimeout(() => { if (live !== this) return; live = null; this.onend?.(); }, 100); }
    }
    Object.assign(window, { SpeechRecognition: Speech, webkitSpeechRecognition: Speech, say: (text: string) => {
      if (!live) return false;
      live.heard.push(Object.assign([{ transcript: text }], { isFinal: true }));
      live.onresult?.({ resultIndex: live.heard.length - 1, results: live.heard });
      return true;
    } });
  });
  const lines: string[] = [];
  await page.route("**/api/nexus/calendar", (r) => r.fulfill({ json: { events: [] } }));
  await page.route("**/api/nexus/voice", (r) => {
    if (r.request().method() === "GET") return r.fulfill({ json: { configured: true, credits: null } });
    lines.push((r.request().postDataJSON() as { text: string }).text);
    return r.fulfill({ contentType: "audio/mpeg", body: tone(seconds) });
  });
  if (!hey) {
    await page.goto("/#/cockpit");
    await page.getByRole("heading", { level: 1 }).click(); // browsers only play sound after a tap
    return lines;
  }
  await page.goto("/#/device");
  await page.getByRole("switch", { name: "Hey Nexus" }).click();
  await expect(page.getByRole("switch", { name: "Hey Nexus" })).toBeChecked();
  return lines;
}
const say = (page: Page, text: string) => expect.poll(() => page.evaluate((t) => (window as unknown as { say(t: string): boolean }).say(t), text)).toBe(true);
const nexus = (page: Page) => page.getByRole("dialog", { name: "Nexus" });

test("Nexus hears the reply after it finishes speaking, and puts itself away at the end", async ({ page }) => {
  const lines = await setup(page);
  await say(page, "Hey Nexus add milk to my list");
  await expect(nexus(page)).toHaveAttribute("data-phase", "Speaking");
  await expect(nexus(page)).toHaveAttribute("data-phase", "Listening");
  await say(page, "what's on my list");
  await expect.poll(() => lines.at(-1)).toBe("One left on today's list, sir: Milk.");
  await expect(nexus(page)).toHaveAttribute("data-phase", "Listening");
  await say(page, "that's all");
  await expect(nexus(page)).toBeHidden();
  // And it is ready to be called again.
  await say(page, "Hey Nexus");
  await expect(nexus(page)).toBeVisible();
});

test("Nexus still listens if the browser never says the voice has ended", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(HTMLMediaElement.prototype, "onended", { set() {}, get: () => null }));
  await setup(page);
  await say(page, "Hey Nexus add milk to my list");
  await expect(nexus(page)).toHaveAttribute("data-phase", "Speaking");
  await expect(nexus(page)).toHaveAttribute("data-phase", "Listening");
});

test("Saying stop, or tapping the core, cuts Nexus off and it listens", async ({ page }) => {
  await setup(page, 20);
  await say(page, "Hey Nexus add milk to my list");
  await expect(nexus(page)).toHaveAttribute("data-phase", "Speaking");
  await say(page, "stop");
  await expect(nexus(page)).toHaveAttribute("data-phase", "Listening");
  await say(page, "add eggs to my list");
  await expect(nexus(page)).toHaveAttribute("data-phase", "Speaking");
  await page.locator(".nx-orb-tap > *").first().click();
  await expect(nexus(page)).toHaveAttribute("data-phase", "Listening");
});

test("Nexus stays open while something waits to be confirmed, and says so when the AI is slow", async ({ page }) => {
  const lines = await setup(page);
  let history: unknown;
  await page.route("**/api/nexus/command", async (r) => {
    history = (r.request().postDataJSON() as { history?: unknown }).history;
    await new Promise((done) => setTimeout(done, 2500));
    await r.fulfill({ status: 500, json: { error: "Sorry, sir." } });
  });
  await say(page, "Hey Nexus log 3 sets of 15 push-ups");
  await expect(nexus(page)).toHaveAttribute("data-phase", "Listening");
  await say(page, "make it the wide ones instead");
  await expect.poll(() => lines.some((l) => /moment|Let me see/.test(l))).toBe(true);
  await expect.poll(() => lines.at(-1)).toContain("Sorry, sir.");
  expect(history).toEqual([{ said: "log 3 sets of 15 push-ups", reply: "Three sets of 15 push-ups, ready to confirm, sir." }]);
  await expect(nexus(page)).toHaveAttribute("data-phase", "Listening");
  await say(page, "that's all");
  await expect(nexus(page)).toHaveAttribute("data-phase", "Ready");
  await expect(page.getByRole("button", { name: "Confirm" })).toBeVisible();
});

for (const hey of [true, false]) {
  test(`A whole conversation runs without the AI, ${hey ? 'started by "Hey Nexus"' : 'with "Hey Nexus" off'}`, async ({ page }) => {
    const lines = await setup(page, 0.3, hey);
    let asked = 0;
    await page.route("**/api/nexus/command", (r) => { asked++; return r.fulfill({ status: 500, json: { error: "no" } }); });
    const talk = async (said: string, answer: string) => {
      await say(page, said);
      // Repeated lines come from this device, so look at the newest line only when it is a new one.
      await expect.poll(() => lines.at(-1)).toBe(answer);
      await expect(nexus(page)).toHaveAttribute("data-phase", "Listening");
    };
    if (hey) await talk("Hey Nexus add milk to my list", "Milk, on today's list, sir.");
    else {
      await page.goto("/#/nexus?said=add milk to my list");
      await expect.poll(() => lines.at(-1)).toBe("Milk, on today's list, sir.");
      await expect(nexus(page)).toHaveAttribute("data-phase", "Listening");
    }
    await talk("and eggs", "Eggs, on today's list, sir.");
    await talk("log 3 sets of 15 push-ups", "Three sets of 15 push-ups, ready to confirm, sir.");
    await talk("make it four sets", "Four sets of 15 push-ups, ready to confirm, sir.");
    // The corrected workout takes the place of the first.
    await expect(page.getByRole("button", { name: "Confirm" })).toHaveCount(1);
    await expect(nexus(page)).toContainText("Push-ups 4 × 15");
    // Something else in between doesn't lose it.
    await talk("okay what's on my list", "Two left on today's list, sir: Milk and Eggs.");
    await talk("yes", "Saved, sir.");
    await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
    await talk("tick off integration by parts", "Which one, sir: Maths, or Further Maths, or Computer Science?");
    await talk("maths", "Ready to confirm, sir.");
    await talk("no", "Dropped, sir.");
    await say(page, "great thanks");
    await expect(nexus(page)).toBeHidden();
    expect(asked).toBe(0);
  });
}
