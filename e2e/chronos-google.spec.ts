import { expect, test, type Page } from "@playwright/test";

// 16:32 London on Wed 14 April 2027 (BST).
const T = new Date("2027-04-14T15:32:00Z");
const event = (id: string, title: string, from: string, to: string) =>
  ({ calendarId: "primary", id, title, start: Date.parse(from), end: Date.parse(to), allDay: false, blockId: null });
const dentist = event("d", "Dentist", "2027-04-14T17:00:00Z", "2027-04-14T18:00:00Z");

/** Google as the Worker reports it: `events` answers each day asked for. */
async function google(page: Page, events: (from: number) => unknown[] | Promise<unknown[]>) {
  await page.route("**/api/google/status", (r) => r.fulfill({ json: { configured: true, connected: true, account: "dan@example.com" } }));
  await page.route("**/api/google/mirror", (r) => r.fulfill({ json: { connected: true, added: 0, updated: 0, deleted: 0, pending: 0 } }));
  await page.route("**/api/google/events?**", async (r) => r.fulfill({ json: { events: await events(Number(new URL(r.request().url()).searchParams.get("from"))) } }));
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
}
const WEDNESDAY = Date.parse("2027-04-13T23:00:00Z");

test("one day's Google events never show on another, however late Google answers", async ({ page }) => {
  let hold = false;
  let answer = () => {};
  await google(page, async (from) => {
    if (from === WEDNESDAY) return [dentist];
    if (hold) await new Promise<void>((done) => { answer = done; });
    return [event("t", "Tutor", "2027-04-15T17:00:00Z", "2027-04-15T18:00:00Z")];
  });
  await expect(page.getByRole("button", { name: /Dentist.*18:00/ })).toBeVisible();
  hold = true;
  await page.getByRole("button", { name: "Next day" }).click();
  await expect(page.getByTestId("day")).toContainText("15 Apr");
  await expect(page.getByRole("button", { name: /Dentist/ })).toHaveCount(0);
  // Back on Wednesday before Thursday's answer lands: it must not replace Wednesday's.
  await page.getByRole("button", { name: "Previous day" }).click();
  await expect(page.getByRole("button", { name: /Dentist.*18:00/ })).toBeVisible();
  const late = page.waitForResponse((r) => r.url().includes(`from=${WEDNESDAY + 86_400_000}`));
  answer();
  await late;
  await page.clock.runFor(200);
  await expect(page.getByRole("button", { name: /Dentist.*18:00/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Tutor/ })).toHaveCount(0);
});

test("an event that runs past midnight keeps its full length when saved", async ({ page }) => {
  const updated: unknown[] = [];
  const shift = event("n", "Night shift", "2027-04-14T21:00:00Z", "2027-04-15T06:00:00Z"); // 22:00 to 07:00
  await google(page, () => [shift]);
  await page.route("**/api/google/events/update", (r) => { updated.push(r.request().postDataJSON()); return r.fulfill({ json: { ok: true } }); });
  await page.getByRole("button", { name: "Next day" }).click();
  await expect(page.getByTestId("day")).toContainText("15 Apr");
  await page.getByRole("button", { name: /Night shift/ }).first().click();
  await expect(page.getByLabel("Start")).toHaveValue("22:00");
  await expect(page.getByLabel("Minutes")).toHaveValue("540");
  await expect(page.getByTestId("starts-on")).toContainText("14 Apr");
  await page.getByLabel("Start").fill("23:00");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator(".toast")).toContainText("Google event updated.");
  expect(updated).toEqual([{ calendarId: "primary", eventId: "n", start: shift.start + 3_600_000, end: shift.end + 3_600_000 }]);
});

test("a delete Google refuses brings the event back", async ({ page }) => {
  await google(page, () => [dentist]);
  await page.route("**/api/google/events/delete", (r) => r.fulfill({ status: 502, json: { error: "Google is busy." } }));
  const it = page.getByRole("button", { name: /Dentist.*18:00/ });
  await it.click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(it).toHaveCount(0);
  await page.clock.runFor(7500);
  await expect(page.locator(".toast")).toContainText("Google is busy.");
  await expect(it).toBeVisible();
});

test("leaving the app finishes a waiting delete", async ({ page }) => {
  const deleted: unknown[] = [];
  await google(page, () => (deleted.length ? [] : [dentist]));
  await page.route("**/api/google/events/delete", (r) => { deleted.push(r.request().postDataJSON()); return r.fulfill({ json: { ok: true } }); });
  await page.getByRole("button", { name: /Dentist.*18:00/ }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => deleted.length).toBe(1);
});

test("a day left open picks up new Google events, and today moves on at midnight", async ({ page }) => {
  let events = [dentist];
  await google(page, (from) => (from === WEDNESDAY ? events : []));
  await expect(page.getByRole("button", { name: /Dentist/ }).first()).toBeVisible();
  events = [dentist, event("c", "Call", "2027-04-14T19:00:00Z", "2027-04-14T20:00:00Z")];
  await page.clock.runFor(5 * 60_000 + 1000);
  await expect(page.getByRole("button", { name: /Call.*20:00/ })).toBeVisible();
  await page.clock.fastForward("07:30:00");
  await expect(page.getByTestId("day")).toContainText("15 Apr");
});

test("double-clicking Save block saves one block", async ({ page }) => {
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  await page.getByRole("option", { name: /Past paper/ }).click();
  await page.getByRole("button", { name: "Save block" }).evaluate((b: HTMLButtonElement) => { b.click(); b.click(); });
  await expect(page.locator(".toast")).toContainText("saved");
  await expect(page.locator(".selection h2")).toHaveText("Planned block");
  const saved = await page.evaluate(async () => {
    const open = await new Promise<IDBDatabase>((done) => { const q = indexedDB.open("entelechy"); q.onsuccess = () => done(q.result); });
    return new Promise<number>((done) => { const q = open.transaction("records").objectStore("records").getAll(); q.onsuccess = () => done(q.result.filter((r: { kind: string }) => r.kind === "block.create").length); });
  });
  expect(saved).toBe(1);
});
