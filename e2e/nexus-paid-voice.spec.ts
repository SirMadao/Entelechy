import { expect, test, type Page } from "@playwright/test";

/** A quarter of a second of tone, as WAV: enough for the browser to really play. */
function tone(): Buffer {
  const n = 2000, b = Buffer.alloc(44 + n);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write("data", 36); b.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) b[44 + i] = 128 + Math.round(60 * Math.sin(i / 3));
  return b;
}

async function setup(page: Page) {
  await page.addInitScript(() => {
    const free: string[] = [];
    Object.assign(window, { free });
    Object.defineProperty(window, "speechSynthesis", { value: {
      getVoices: () => [{ name: "Test", lang: "en-GB", localService: true }], cancel() {}, addEventListener() {}, removeEventListener() {},
      speak(u: SpeechSynthesisUtterance) { free.push(u.text); setTimeout(() => u.onend?.({} as SpeechSynthesisEvent), 0); },
    } });
    Object.defineProperty(SpeechSynthesisUtterance.prototype, "voice", { set() {}, get: () => null });
  });
}
const free = (page: Page) => page.evaluate(() => (window as unknown as { free: string[] }).free);
const credits = (used: number) => ({ configured: true, credits: { used, limit: 40_000, resetsAt: Date.UTC(2027, 0, 23) } });

test("Nexus uses the paid voice, shows what is left, and goes back to the free one when it runs out", async ({ page }) => {
  await setup(page);
  const asked: string[] = [];
  let out = false;
  await page.route("**/api/nexus/voice", (r) => {
    if (r.request().method() === "GET") return r.fulfill({ json: credits(asked.length ? 10_000 : 0) });
    asked.push((r.request().postDataJSON() as { text: string }).text);
    return out ? r.fulfill({ status: 402, json: { error: "This month's voice credits have run out.", resetsAt: null } }) : r.fulfill({ contentType: "audio/mpeg", body: tone() });
  });
  await page.goto("/#/device");
  const settings = page.getByRole("region", { name: "Nexus settings" });
  await expect(settings.getByLabel("Voice")).toHaveValue("paid");
  await expect(settings).toContainText("40,000 of 40,000 voice credits left (100%) until 23 January");

  await settings.getByRole("button", { name: "Hear Nexus" }).click();
  await expect(settings).toContainText("30,000 of 40,000 voice credits left (75%)");
  expect(asked).toHaveLength(1);
  expect(await free(page)).toEqual([]);

  // The same line again comes from this device, without asking the server.
  await settings.getByRole("button", { name: "Hear Nexus" }).click();
  await page.waitForTimeout(600);
  expect(asked).toHaveLength(1);

  await page.evaluate(() => caches.delete("entelechy-voice"));
  out = true;
  await settings.getByRole("button", { name: "Hear Nexus" }).click();
  await expect(settings).toContainText("credits have run out. Nexus used this device’s own voice.");
  expect(await free(page)).toHaveLength(1);

  // Choosing a free voice stops the paid one being asked at all, and is remembered.
  await settings.getByLabel("Voice").selectOption("Test");
  await settings.getByRole("button", { name: "Hear Nexus" }).click();
  await expect.poll(() => free(page)).toHaveLength(2);
  expect(asked).toHaveLength(2);
  await page.reload();
  await expect(settings.getByLabel("Voice")).toHaveValue("Test");
});

test("a slow paid voice doesn't keep Dan waiting", async ({ page }) => {
  await setup(page);
  await page.route("**/api/nexus/voice", (r) => r.request().method() === "GET" ? r.fulfill({ json: credits(0) }) : undefined);
  await page.goto("/#/device");
  await page.getByRole("button", { name: "Hear Nexus" }).click();
  await expect.poll(() => free(page), { timeout: 5000 }).toHaveLength(1);
  await expect(page.getByRole("region", { name: "Nexus settings" })).toContainText("too slow");
});
