import { expect, test, type Page } from "@playwright/test";

const T = new Date("2026-12-17T08:00:00Z"); // a Thursday
const entry = (o: object) => ({ title: "Maths", activity: "", subject: "", day: "friday", start: "09:00", end: "10:00", unsure: false, ...o });

/** A small real picture, so the app's own shrinking and JPEG step runs. */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

async function open(page: Page, entries: object[], sent: { photoBase64?: string }[] = [], todos: object[] = []) {
  await page.addInitScript(() => {
    localStorage.setItem("entelechy.motion", "system");
    Object.defineProperty(window, "speechSynthesis", { value: undefined });
    class Speech { onend?: () => void; start() {} abort() { this.onend?.(); } stop() { this.onend?.(); } }
    Object.assign(window, { SpeechRecognition: Speech, webkitSpeechRecognition: Speech });
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/google/**", (r) => r.fulfill({ status: 503, json: { error: "not set up" } }));
  await page.route("**/api/nexus/schedule", (r) => {
    sent.push(r.request().postDataJSON());
    return r.fulfill({ json: { schedule: { entries, todos, note: "" }, source: { provider: "Anthropic", model: "Claude Sonnet 5.5" }, costPence: 3, spentPence: 9, capPence: 200 } });
  });
  await page.clock.setFixedTime(T);
  await page.goto("/#/nexus");
  return page.getByRole("dialog", { name: "Nexus" });
}
const photo = { name: "rota.png", mimeType: "image/png", buffer: PNG };

test("A schedule photo is checked and corrected, then added to Chronos, and can be undone", async ({ page }) => {
  const sent: { photoBase64?: string }[] = [];
  const panel = await open(page, [entry({}), entry({ title: "Gym", start: "17:00", end: "18:00" }), entry({ title: "Work", day: "", start: "18:00", end: "21:00", unsure: true })], sent);
  await expect(panel.getByRole("button", { name: "Photo of a schedule" })).toBeEnabled();
  await expect(panel.getByLabel("Schedule photo")).toBeHidden();
  await panel.getByLabel("Schedule photo").setInputFiles(photo);
  const card = panel.getByRole("article", { name: "Schedule from photo" });
  await expect(card.getByRole("listitem")).toHaveCount(3);
  // Redrawn on the device as a JPEG before it is sent.
  expect(sent[0]!.photoBase64).toMatch(/^\/9j\//);
  await expect(card.getByRole("button", { name: "Fix or drop the marked rows" })).toBeDisabled();
  await card.getByLabel("Day of Work").fill("2026-12-18");
  await card.getByRole("button", { name: "Drop Gym" }).click();
  await expect(panel).toHaveJSProperty("scrollLeft", 0);
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
  await card.getByRole("button", { name: "Add 2 entries to Chronos" }).click();
  await expect(card.getByRole("status")).toContainText("Added 2 entries to Chronos");
  await card.getByRole("button", { name: "Undo" }).click();
  await expect(card.getByRole("status")).toContainText("Undone");
});

test("Saved rows are there in Chronos, and the same photo again adds nothing", async ({ page }) => {
  const panel = await open(page, [entry({ day: "thursday", start: "11:00", end: "12:00" })]);
  await panel.getByLabel("Schedule photo").setInputFiles(photo);
  await panel.getByRole("button", { name: "Add 1 entry to Chronos" }).click();
  await panel.getByLabel("Schedule photo").setInputFiles(photo);
  await expect(panel.getByText("Already in Chronos, so it will be left out")).toBeVisible();
  await expect(panel.getByRole("button", { name: /^Add/ })).toHaveCount(0);
  await page.goto("/#/chronos");
  await expect(panel).toBeHidden();
  await expect(page.getByText("Maths", { exact: true }).first()).toBeVisible();
});

test("A planner page's to-dos go on that day's list with its entries", async ({ page }) => {
  const panel = await open(page, [entry({ title: "Essay", day: "2026-12-17", start: "11:00", end: "12:00" })], [],
    [{ title: "Essay", day: "2026-12-17", mark: "none" }, { title: "Read", day: "2026-12-17", mark: "none" }, { title: "Tidy", day: "2026-12-17", mark: "tick" }]);
  await panel.getByLabel("Schedule photo").setInputFiles(photo);
  await expect(panel.getByRole("list", { name: "To-dos" }).getByRole("listitem")).toHaveCount(2);
  await panel.getByRole("button", { name: "Drop to-do Read" }).click();
  await panel.getByRole("button", { name: "Add 1 entry and 1 to-do to Chronos" }).click();
  await expect(panel.getByRole("status").last()).toContainText("Added 1 entry and 1 to-do to Chronos");
  await page.goto("/#/chronos");
  await expect(panel).toBeHidden();
  await expect(page.getByRole("button", { name: /Essay.*11:00 – 12:00/ })).toBeVisible();
});

test("Backing out of the photo picker keeps Nexus open, and a failure is explained", async ({ page }) => {
  const panel = await open(page, []);
  await panel.getByLabel("Schedule photo").evaluate((el) => el.dispatchEvent(new Event("cancel", { bubbles: true })));
  await expect(panel).toBeVisible();
  await page.route("**/api/nexus/schedule", (r) => r.fulfill({ status: 402, json: { error: "limit" } }));
  await panel.getByLabel("Schedule photo").setInputFiles(photo);
  await expect(panel.getByRole("alert")).toContainText("£2 limit");
  await expect(panel.getByRole("button", { name: "Photo of a schedule" })).toBeEnabled();
});
