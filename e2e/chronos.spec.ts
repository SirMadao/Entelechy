import { expect, test, type Locator, type Page } from "@playwright/test";

// 16:32 London on Wed 14 April 2027 (BST).
const T = new Date("2027-04-14T15:32:00Z");
const WED = /Wed(nesday)?,? 14 Apr(il)? 2027/;

/** Clicks the day view at a London clock time, scrolling it there first. */
async function clickAt(page: Page, hours: number) {
  const scroll = page.getByTestId("day-scroll");
  await scroll.scrollIntoViewIfNeeded();
  await scroll.evaluate((el, h) => { el.scrollTop = (el.scrollHeight * (h - 1)) / 24; }, hours);
  const box = (await page.getByTestId("track").boundingBox())!;
  await page.mouse.click(box.x + box.width - 10, box.y + box.height * (hours / 24) + 2);
}

/** How many block deletes this device has saved. */
const savedDeletes = (page: Page) => page.evaluate(() => new Promise<number>((resolve, reject) => {
  const open = indexedDB.open("entelechy");
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const all = open.result.transaction("records").objectStore("records").getAll();
    all.onerror = () => reject(all.error);
    all.onsuccess = () => { open.result.close(); resolve(all.result.filter((r: { kind: string }) => r.kind === "block.delete").length); };
  };
}));

/** Deletes with the block's own × on desktop; the phone hides it, so select and use Delete. */
async function deleteBlock(page: Page, block: Locator, name: string) {
  if (await page.locator(".chronos2 .cross").first().isVisible()) {
    await block.hover();
    await page.getByRole("button", { name: `Delete ${name}`, exact: true }).click();
  } else {
    await block.click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
  }
}

/** Waits until a record of this kind is on the device: a delete is saved just after its Undo runs out, and a reload sooner would cut it off. */
const saved = (page: Page, kind: string) => expect.poll(() => page.evaluate((k) => new Promise<number>((resolve, reject) => {
  const open = indexedDB.open("entelechy");
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const all = open.result.transaction("records").objectStore("records").getAll();
    all.onsuccess = () => { open.result.close(); resolve((all.result as { kind: string }[]).filter((r) => r.kind === k).length); };
  };
}), kind)).toBeGreaterThan(0);

test("plan a block without Google: draft, save, then delete with undo", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { opened: string[] }).opened = [];
    window.open = ((url: string) => { (window as unknown as { opened: string[] }).opened.push(url); return null; }) as typeof window.open;
  });
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  await expect(page.getByTestId("day")).toHaveText(WED);
  // The day view opens an hour before now (16:32 → 15:00 at the top).
  const top = await page.getByTestId("day-scroll").evaluate((el) => Math.round((24 * el.scrollTop) / el.scrollHeight));
  expect(top).toBe(15);

  // Picking an activity makes a draft with its usual length.
  await page.getByRole("option", { name: /Past paper/ }).click();
  await expect(page.locator(".selection h2")).toHaveText("Draft block");
  await expect(page.getByLabel("Minutes")).toHaveValue("90");
  await page.getByLabel("Subject").selectOption("AQA Maths");
  await page.getByLabel("Start").fill("17:15");
  await page.getByLabel("Minutes").fill("45");
  await expect(page.getByRole("button", { name: /Past paper.*DRAFT.*17:15 – 18:00/ })).toBeVisible();
  await page.getByRole("button", { name: "Save block" }).click();
  await expect(page.locator(".toast")).toContainText("Past paper · AQA Maths saved. Connect Google");
  // No Google draft tab any more: blocks reach Google through the Worker once connected (D-052).
  expect(await page.evaluate(() => (window as unknown as { opened: string[] }).opened)).toEqual([]);

  // It stays after a reload; deleting it offers Undo, and the delete only lands after that.
  await page.reload();
  const block = page.getByRole("button", { name: /Past paper · AQA Maths.*17:15 – 18:00/ });
  await expect(block).toBeVisible();
  await block.click();
  await expect(page.locator(".selection h2")).toHaveText("Planned block");
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(block).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(block).toBeVisible();
  await deleteBlock(page, block, "Past paper · AQA Maths");
  await expect(block).toHaveCount(0);
  await page.clock.runFor(8000);
  await saved(page, "block.delete");
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
  // Undo goes just before the delete is saved, so wait for the save: a reload in between would lose it.
  await expect.poll(() => savedDeletes(page)).toBe(1);
  await page.reload();
  await expect(page.getByTestId("day")).toHaveText(WED);
  await expect(block).toHaveCount(0);
});

test("tap the day to draft, delete the draft, and move between days", async ({ page }) => {
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  await expect(page.locator(".selection h2")).toHaveText("Choose a time");
  await clickAt(page, 18.25);
  await expect(page.getByLabel("Start")).toHaveValue("18:15");
  const draft = page.getByRole("button", { name: /DRAFT.*18:15/ });
  await expect(draft).toBeVisible();

  // One tap deletes the draft, and Undo brings it back.
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(draft).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(draft).toBeVisible();
  // The notice goes by itself (it used to stay for good after deleting a draft).
  await draft.click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Draft deleted")).toBeVisible();
  await page.clock.runFor(8000);
  await expect(page.getByText("Draft deleted")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);

  await page.getByRole("button", { name: "Next day" }).click();
  await expect(page.getByTestId("day")).toHaveText(/Thu(rsday)?,? 15 Apr(il)? 2027/);
  await expect(draft).toHaveCount(0);
  await page.getByLabel("Choose date").fill("2027-05-20");
  await expect(page.getByTestId("day")).toHaveText(/Thu(rsday)?,? 20 May 2027/);
  await page.getByRole("button", { name: "Previous day" }).click();
  await expect(page.getByTestId("day")).toHaveText(/Wed(nesday)?,? 19 May 2027/);
  await page.getByRole("button", { name: "Today" }).click();
  await expect(page.getByTestId("day")).toHaveText(WED);
});

test("make, edit and delete your own activity", async ({ page }) => {
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  await page.getByRole("button", { name: "＋ New activity" }).click();
  await page.getByLabel("Activity name").fill("Baking");
  await page.getByLabel("Default length in minutes").fill("45");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const chip = page.getByRole("option", { name: /Baking/ });
  await expect(chip).toHaveAttribute("aria-selected", "true");
  await expect(page.getByLabel("Minutes")).toHaveValue("45");

  // Rename it from its ••• button.
  await page.getByRole("button", { name: "Edit or delete Baking" }).click();
  await expect(page.getByLabel("Activity name")).toHaveValue("Baking");
  await page.getByLabel("Activity name").fill("Baking club");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("option", { name: /Baking club/ })).toBeVisible();

  // Delete it, undo, then delete for good.
  await page.getByRole("button", { name: "Edit or delete Baking club" }).click();
  await page.getByRole("button", { name: "Delete activity" }).click();
  await expect(chip).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(chip).toBeVisible();
  await page.getByRole("button", { name: "Edit or delete Baking club" }).click();
  await page.getByRole("button", { name: "Delete activity" }).click();
  await page.clock.runFor(8000);
  await saved(page, "activity.delete");
  await page.reload();
  await expect(page.getByRole("option", { name: /Past paper/ })).toBeVisible();
  await expect(chip).toHaveCount(0);
});

test("with Google connected: see, move, add and delete events", async ({ page }) => {
  let mirrored = 0;
  const updated: unknown[] = [];
  const deleted: unknown[] = [];
  let events = [{ calendarId: "primary", id: "abc", title: "Dentist", start: Date.parse("2027-04-14T17:00:00Z"), end: Date.parse("2027-04-14T18:00:00Z"), allDay: false, blockId: null as string | null }];
  await page.route("**/api/google/status", (r) => r.fulfill({ json: { configured: true, connected: true, account: "dan@example.com" } }));
  await page.route("**/api/google/events?**", (r) => r.fulfill({ json: { events } }));
  await page.route("**/api/google/mirror", (r) => { mirrored++; return r.fulfill({ json: { connected: true, added: 0, updated: 0, deleted: 0, pending: 0 } }); });
  await page.route("**/api/google/events/update", (r) => {
    const body = r.request().postDataJSON() as { start: number; end: number };
    updated.push(body);
    events = events.map((e) => ({ ...e, start: body.start, end: body.end }));
    return r.fulfill({ json: { ok: true } });
  });
  await page.route("**/api/google/events/delete", (r) => { deleted.push(r.request().postDataJSON()); events = []; return r.fulfill({ json: { ok: true } }); });
  await page.addInitScript(() => { window.open = (() => { throw new Error("no drafts when connected"); }) as typeof window.open; });
  await page.clock.install({ time: T });
  await page.goto("/#/chronos?google=connected");
  await expect(page.locator(".toast")).toContainText("Google Calendar connected.");
  await expect(page.getByRole("button", { name: "Google connection" })).toContainText("Connected as dan@example.com");
  // Opening Chronos catches Google up on blocks made elsewhere.
  await expect.poll(() => mirrored).toBe(1);

  // Google's own event shows, marked as Google (18:00 London). Moving it updates Google.
  const dentist = page.getByRole("button", { name: /Dentist.*18:00 – 19:00/ });
  await expect(dentist).toBeVisible();
  await expect(dentist).toHaveClass(/gcal/);
  await dentist.click();
  await expect(page.locator(".selection h2")).toHaveText("Google event");
  await page.getByLabel("Start").fill("19:00");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator(".toast")).toContainText("Google event updated.");
  expect(updated).toEqual([{ calendarId: "primary", eventId: "abc", start: Date.parse("2027-04-14T18:00:00Z"), end: Date.parse("2027-04-14T19:00:00Z") }]);
  const moved = page.getByRole("button", { name: /Dentist.*19:00 – 20:00/ });
  await expect(moved).toBeVisible();

  // Saving a draft syncs it and has the Worker add the event (D-052), no draft tab.
  await clickAt(page, 20.5);
  await page.getByRole("button", { name: "Save block" }).click();
  await expect(page.locator(".toast")).toContainText("Revision · AQA Maths saved to Google Calendar");
  expect(mirrored).toBe(2);

  // Deleting a Google event can be undone; it reaches Google once Undo goes.
  await deleteBlock(page, moved, "Dentist");
  await expect(moved).toHaveCount(0);
  expect(deleted).toEqual([]);
  await page.clock.runFor(8000);
  await expect.poll(() => deleted).toEqual([{ calendarId: "primary", eventId: "abc" }]);
  await expect(moved).toHaveCount(0);
});

test("a Google problem stays on screen with the reason", async ({ page }) => {
  await page.route("**/api/google/status", (r) => r.fulfill({ json: { configured: true, connected: true, account: "dan@example.com" } }));
  await page.route("**/api/google/events?**", (r) => r.fulfill({ status: 502, json: { error: "The Google Calendar API is turned off in your Google Cloud project." } }));
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  await expect(page.getByRole("alert")).toContainText("Calendar API is turned off");
  await page.clock.runFor(10_000);
  await expect(page.getByRole("alert")).toBeVisible();
});

test("a saved block can change subject and be copied to the next day", async ({ page, isMobile }) => {
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  await page.getByRole("option", { name: /Past paper/ }).click();
  await page.getByLabel("Subject").selectOption("AQA Maths");
  await page.getByLabel("Start").fill("17:15");
  await page.getByLabel("Minutes").fill("45");
  await page.getByRole("button", { name: "Save block" }).click();
  await expect(page.locator(".selection h2")).toHaveText("Planned block");

  await page.getByLabel("Subject").selectOption("Edexcel Further Maths");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("button", { name: /Past paper · Edexcel Further Maths.*17:15 – 18:00/ })).toBeVisible();

  await page.getByRole("button", { name: "Copy to the next day" }).click();
  await expect(page.getByTestId("day")).toHaveText(/Thu(rsday)?,? 15 Apr(il)? 2027/);
  await expect(page.getByLabel("Subject")).toHaveValue("Edexcel Further Maths");
  await expect(page.getByRole("button", { name: /DRAFT.*17:15 – 18:00/ })).toBeVisible();
  await page.getByRole("button", { name: "Save block" }).click();
  await expect(page.getByRole("button", { name: /Past paper · Edexcel Further Maths.*17:15 – 18:00/ })).toBeVisible();
  await page.getByRole("button", { name: "Today" }).click();
  await expect(page.getByRole("button", { name: /Past paper · Edexcel Further Maths.*17:15 – 18:00/ })).toBeVisible();
  // The phone stacks its panels.
  if (!isMobile) expect(await page.evaluate(() => {
    const [planner, panel] = [".planner", ".selection"].map((s) => document.querySelector(`.chronos2 ${s}`)!.getBoundingClientRect().bottom);
    return panel! - planner!;
  })).toBeLessThanOrEqual(1);
});
