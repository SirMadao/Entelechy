import { expect, type Page } from "@playwright/test";

/** `seconds` of quiet tone as WAV, which the browser really plays. */
function tone(seconds: number): Buffer {
  const n = Math.round(8000 * seconds), b = Buffer.alloc(44 + n, 128);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write("data", 36); b.writeUInt32LE(n, 40);
  return b;
}

/** An on-device microphone that hears what `say` sends, one session at a time like the browser's. */
export async function setup(page: Page, seconds = 0.4, hey = true) {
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
export const say = (page: Page, text: string) => expect.poll(() => page.evaluate((t) => (window as unknown as { say(t: string): boolean }).say(t), text)).toBe(true);
