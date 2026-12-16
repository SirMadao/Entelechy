import { expect, test } from "@playwright/test";

// 16:32 London on Wed 14 April 2027 (BST).
const T = new Date("2027-04-14T15:32:00Z");

test("plan a block and open it as a Google Calendar draft", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { opened: string[] }).opened = [];
    window.open = ((url: string) => { (window as unknown as { opened: string[] }).opened.push(url); return null; }) as typeof window.open;
  });
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  await expect(page.getByTestId("day")).toHaveText("Wed, 14 April 2027");
  // The day view opens an hour before now (16:32 → 15:00 at the top).
  const top = await page.getByTestId("day-scroll").evaluate((el) => Math.round((24 * el.scrollTop) / el.scrollHeight));
  expect(top).toBe(15);

  await page.getByRole("option", { name: /Past paper/ }).click();
  await expect(page.getByLabel("Duration")).toHaveValue("90");
  await page.getByLabel("Subject").selectOption("AQA Maths");
  await page.getByLabel("Start").fill("17:15");
  await page.getByLabel("Duration").selectOption("45");
  await page.getByRole("button", { name: "Open in Google Calendar ↗" }).click();
  await expect(page.getByRole("status").first()).toContainText("Added Past paper · AQA Maths at 17:15");

  const opened = await page.evaluate(() => (window as unknown as { opened: string[] }).opened);
  const url = new URL(opened[0]!);
  expect(url.searchParams.get("text")).toBe("Past paper · AQA Maths");
  expect(url.searchParams.get("dates")).toBe("20270414T161500Z/20270414T170000Z");

  // It stays on the plan after a reload, and can be removed.
  await page.reload();
  const block = page.getByRole("button", { name: /Past paper.*17:15 – 18:00/ });
  await expect(block).toBeVisible();
  await block.click();
  await page.getByRole("button", { name: "Remove from plan", exact: true }).click();
  await expect(block).toHaveCount(0);
});

test("tapping the day view sets the start time; days move with the arrows", async ({ page }) => {
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  const track = page.getByTestId("track");
  await expect(page.getByRole("button", { name: "Clear draft" })).toHaveCount(0); // no draft until a time is picked
  await page.getByTestId("day-scroll").scrollIntoViewIfNeeded();
  await page.getByTestId("day-scroll").evaluate((el) => { el.scrollTop = (el.scrollHeight * 17) / 24; });
  const box = (await track.boundingBox())!;
  // The track is the whole day: a quarter past 18:00 is 18.25 hours down it.
  await page.mouse.click(box.x + box.width - 10, box.y + box.height * (18.25 / 24) + 2);
  await expect(page.getByLabel("Start")).toHaveValue("18:15");
  // The draft shows, and one tap clears it.
  await page.getByRole("button", { name: "Clear draft" }).click();
  await expect(page.getByRole("button", { name: "Clear draft" })).toHaveCount(0);
  await page.getByRole("button", { name: "Next day" }).click();
  await expect(page.getByTestId("day")).toHaveText("Thu, 15 April 2027");
  await page.getByRole("button", { name: "Today" }).click();
  await expect(page.getByTestId("day")).toHaveText("Wed, 14 April 2027");
});

test("add your own activity, plan with it, then delete it", async ({ page }) => {
  await page.addInitScript(() => { window.open = (() => null) as typeof window.open; });
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  await page.getByRole("button", { name: "+ New activity" }).click();
  await page.getByLabel("Activity name").fill("Reading");
  await page.getByLabel("Usual length").selectOption("45");
  await page.getByRole("button", { name: "Add activity" }).click();
  await expect(page.getByRole("option", { name: /Reading/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByLabel("Duration")).toHaveValue("45");
  await page.getByLabel("Start").fill("19:00");
  await page.getByRole("button", { name: "Next day" }).click();
  await page.getByRole("button", { name: "Open in Google Calendar ↗" }).click();
  await expect(page.getByRole("status").first()).toContainText("Added Reading at 19:00");

  // It shows under "Coming up" from today, and the link jumps to that day.
  await page.getByRole("button", { name: "Today" }).click();
  await page.getByRole("button", { name: /Thu, 15 Apr/ }).click();
  await expect(page.getByTestId("day")).toHaveText("Thu, 15 April 2027");

  // Deleting the activity hides it from the list but keeps the planned block's name.
  await page.getByRole("button", { name: "Delete activities" }).click();
  await page.getByRole("button", { name: "Delete Reading" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("option", { name: /Reading/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Reading.*19:00 – 19:45/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("option", { name: /Reading/ })).toHaveCount(0);
});

test("with Google connected: see events, add directly, delete an event", async ({ page }) => {
  const posted: unknown[] = [];
  const deleted: unknown[] = [];
  let events = [{ calendarId: "primary", id: "abc", title: "Dentist", start: Date.parse("2027-04-14T17:00:00Z"), end: Date.parse("2027-04-14T18:00:00Z"), allDay: false, blockId: null }];
  await page.route("**/api/google/status", (r) => r.fulfill({ json: { configured: true, connected: true, account: "dan@example.com" } }));
  await page.route("**/api/google/events?**", (r) => r.fulfill({ json: { events } }));
  await page.route("**/api/google/events", (r) => { posted.push(r.request().postDataJSON()); return r.fulfill({ json: { calendarId: "ent", id: "x" } }); });
  await page.route("**/api/google/events/delete", (r) => { deleted.push(r.request().postDataJSON()); events = []; return r.fulfill({ json: { ok: true } }); });
  await page.addInitScript(() => { window.open = (() => { throw new Error("no drafts when connected"); }) as typeof window.open; });
  await page.clock.install({ time: T });
  await page.goto("/#/chronos?google=connected");
  await expect(page.getByRole("status").first()).toContainText("Google Calendar connected.");
  await expect(page.getByText("Google Calendar connected (dan@example.com).")).toBeVisible();

  // Google's own event shows in the day view (18:00 London).
  const dentist = page.getByRole("button", { name: /Dentist.*18:00 – 19:00/ });
  await expect(dentist).toBeVisible();

  // Adding goes straight to Google, no draft tab.
  await page.getByLabel("Start").fill("20:00");
  await page.getByRole("button", { name: "Add to Google Calendar" }).click();
  await expect(page.getByRole("status").first()).toContainText("to Google Calendar");
  expect(posted).toHaveLength(1);
  expect(posted[0]).toMatchObject({ title: "Revision · AQA Maths", start: Date.parse("2027-04-14T19:00:00Z") });

  // Deleting asks once.
  await dentist.click();
  await page.getByRole("button", { name: "Delete from Google Calendar", exact: true }).click();
  await page.getByRole("button", { name: "Yes, delete", exact: true }).click();
  expect(deleted).toEqual([{ calendarId: "primary", eventId: "abc" }]);
  await expect(dentist).toHaveCount(0);
});
