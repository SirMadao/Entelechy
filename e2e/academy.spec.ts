import { expect, test, type Page } from "@playwright/test";

const T = new Date("2027-01-10T09:00:00Z");

/** Types whole rows into the mapping grid, Enter after each (accepts the top suggestion). */
async function typeRows(page: Page, lines: string[]) {
  await page.getByLabel("Question for new part").last().focus();
  for (const l of lines) {
    await page.keyboard.type(l);
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Question for new part").last()).toBeFocused();
  }
}

async function mapPaper(page: Page, series: string, lines: string[]) {
  await page.getByLabel("Series").fill(series);
  await typeRows(page, lines);
  await page.getByRole("button", { name: "Save mapping" }).click();
}

async function sitAndMark(page: Page, scores: string[]) {
  await page.getByRole("radio", { name: "Timed", exact: true }).click();
  await page.getByRole("button", { name: "Start marking" }).click();
  const first = page.getByLabel(/^Score for /).first();
  await first.focus();
  for (const s of scores) {
    await page.keyboard.type(s);
    await page.keyboard.press("Enter"); // the last Enter saves
  }
  await expect(page.getByTestId("draft-state")).toHaveText("Saved");
}

/** Whether every row of the draft kept on this device has its topic. */
const draftMapped = (page: Page) => page.evaluate(() => new Promise<boolean>((done) => {
  const ask = indexedDB.open("entelechy");
  ask.onsuccess = () => {
    const get = ask.result.transaction("meta").objectStore("meta").get("academy.mapDraft");
    get.onsuccess = () => {
      ask.result.close();
      const rows: { q: string; topics: string[] }[] = get.result?.value?.rows ?? [];
      done(rows.some((r) => r.q === "3") && rows.every((r) => !r.q || r.topics.length > 0));
    };
  };
}));

test("map a new paper by typing topic words, then mark it", async ({ page }) => {
  await page.clock.install({ time: T });
  await page.goto("/#/academy");
  await page.getByRole("button", { name: "Past papers →" }).click();
  await expect(page.getByText("Map a new paper", { exact: true })).toBeVisible();
  await expect(page.getByTestId("explain")).toContainText("once per paper");

  // Suggestions: words find topics, arrows choose, Tab accepts and moves on.
  await page.getByLabel("Question for new part").focus();
  await page.keyboard.type("1a 2 surds");
  const list = page.getByRole("listbox", { name: "Matching topics" });
  await expect(list.getByRole("option").first()).toContainText("B2");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Topic for 1(a)")).toHaveValue("Surds and rationalising denominators");
  // A later part of the same question inherits the topic; Enter moves to the next gap.
  await page.keyboard.type("1b 3");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Topic for 1(b)")).toHaveValue("Surds and rationalising denominators");
  await typeRows(page, ["2 5 integration by parts"]);
  // A row left unmapped stops the save and is listed.
  await page.keyboard.type("3 4 zzzz ");
  await page.keyboard.press("Enter");
  await page.getByLabel("Series").fill("June 2023");
  await page.getByRole("button", { name: "Save mapping" }).click();
  await expect(page.getByText(/Map 1 more part/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Still unmapped" })).toContainText("Q3");
  // Fixing it by typing other words and picking with the arrow keys.
  await page.getByLabel("Topic for 3").fill("quadratic");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("mapped-count")).toHaveText("4");
  await expect(page.getByText("14 of 100 marks", { exact: true })).toBeVisible();
  // The draft survives a reload until it is saved. It is stored just after it shows, so wait for that.
  await expect.poll(() => draftMapped(page)).toBe(true);
  await page.reload();
  await expect(page.getByLabel("Topic for 2")).toHaveValue("Integration by substitution and by parts");
  await page.getByLabel("Topic for 3").focus();
  await page.keyboard.press("Control+s");

  // How it was sat, then marks: Enter moves on, s skips, Shift+Enter goes back.
  await page.getByRole("radio", { name: "Untimed" }).click();
  await page.getByRole("button", { name: "Start marking" }).click();
  await page.getByLabel("Score for 1(a), out of 2").focus();
  await page.keyboard.type("2");
  await page.keyboard.press("Enter");
  await page.keyboard.type("9"); // more than 3
  await expect(page.getByRole("alert")).toContainText("whole number up to");
  await page.keyboard.press("Shift+Enter");
  await expect(page.getByLabel("Score for 1(a), out of 2")).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.type("1");
  await page.keyboard.press("Enter");
  await page.keyboard.type("s");
  await page.keyboard.press("Enter");
  await page.keyboard.type("1");
  await expect(page.getByTestId("draft-state")).toHaveText("Draft · 4 unsaved");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("draft-state")).toHaveText("Saved");

  // Skipped parts are left out of the total (D-033).
  await expect(page.getByTestId("paper-score")).toHaveText("4");
  await expect(page.getByText("/ 9 marks · 1 skipped")).toBeVisible();
  await expect(page.getByTestId("parts-marked")).toHaveText("4 / 4 parts marked");
  await expect(page.getByTestId("fully-logged")).toHaveCount(0);

  // Survives a reload, from the device's own storage.
  await page.reload();
  await expect(page.getByTestId("paper-score")).toHaveText("4");
  await expect(page.getByRole("combobox", { name: "Paper" })).toHaveValue(/.+/);
  await expect(page.getByRole("combobox", { name: "Paper" }).locator("option:checked")).toHaveText("AQA Maths P1 · June 2023");

  // Optional mistake type on a part that lost marks (D-025), totalled by type.
  await expect(page.getByLabel(/^Why marks were lost on /)).toHaveCount(2);
  await page.getByLabel(/^Why marks were lost on /).first().selectOption({ label: "Ran out of time" });
  await expect(page.getByTestId("draft-state")).toHaveText("Draft · 1 unsaved");
  await page.getByRole("button", { name: "Save paper" }).click();
  await expect(page.getByTestId("draft-state")).toHaveText("Saved");
  await expect(page.getByTestId("mistake-types")).toContainText("Ran out of time");
  await expect(page.getByText(/not tagged yet/)).toBeVisible();
});

test("weakest topics appear once two papers give enough evidence", async ({ page }) => {
  await page.clock.install({ time: T });
  await page.goto("/#/academy");
  await page.getByRole("button", { name: "Past papers →" }).click();
  await mapPaper(page, "June 2022", ["1 6 surds", "2 6 quadratics"]);
  await sitAndMark(page, ["1", "6"]);
  await expect(page.getByTestId("fully-logged")).toBeVisible();
  await expect(page.getByText(/Not enough evidence yet/)).toBeVisible();

  await page.getByRole("combobox", { name: "Paper" }).selectOption({ label: "+ Map a new paper" });
  await mapPaper(page, "June 2023", ["1 6 surds", "2 6 quadratics"]);
  await sitAndMark(page, ["2", "5"]);

  const weakest = page.getByTestId("weakest");
  await expect(weakest.getByRole("button").first()).toContainText("B2");
  await weakest.getByRole("button").first().click();
  await expect(weakest.getByText(/lost 9 of 12 marks/)).toBeVisible();
});

test("Further Maths and Computer Science papers map to their own spec topics", async ({ page }) => {
  test.setTimeout(60_000); // two papers typed key by key
  await page.goto("/#/academy");
  await page.getByRole("button", { name: "Past papers →" }).click();
  await page.getByLabel("Subject").selectOption({ label: "Edexcel Further Maths" });
  await page.getByLabel("Component").selectOption({ label: "Core Pure 1" });
  await expect(page.getByText("75 marks on this paper")).toBeVisible();
  await mapPaper(page, "June 2023", ["1 5 de moivre", "2 7 integrating factor"]);
  await expect(page.getByRole("combobox", { name: "Paper" }).locator("option:checked")).toHaveText("Edexcel Further Maths CP1 · June 2023");
  await page.getByRole("button", { name: "Start marking" }).click();
  await expect(page.getByText("De Moivre's theorem")).toBeVisible();

  await page.getByRole("combobox", { name: "Paper" }).selectOption({ label: "+ Map a new paper" });
  await page.getByLabel("Subject").selectOption({ label: "OCR Computer Science" });
  await page.getByLabel("Component").selectOption({ label: "Algorithms and programming" });
  await mapPaper(page, "June 2024", ["1a 4 binary search"]);
  await page.getByRole("button", { name: "Start marking" }).click();
  await expect(page.getByRole("cell", { name: "Algorithms", exact: true })).toBeVisible(); // 2.3.1
});

test("overview: exam dates, Revise next, ticking a topic and filters", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-01-10T09:00:00Z") });
  await page.goto("/#/academy");
  await page.getByRole("button", { name: /Edexcel Further Maths/ }).click();
  await expect(page.getByRole("button", { name: "Core Pure 1 / 12 May" })).toBeVisible();
  await expect(page.getByText("122 days")).toBeVisible(); // 10 Jan → 12 May
  await expect(page.getByTestId("coverage")).toHaveText("0");
  await expect(page.getByTestId("revise-next")).toContainText("Never tested, never revised");

  // Tick a topic revised today: coverage goes up, it shows as Recent.
  await page.getByRole("button", { name: "Mark De Moivre's theorem revised today" }).click();
  await expect(page.getByTestId("coverage")).toHaveText("1");
  await page.getByRole("button", { name: /^Recent \(/ }).click();
  await expect(page.getByRole("button", { name: "Recent (1)" })).toBeVisible();
  await expect(page.locator(".topic-list li")).toHaveCount(1);
  await page.getByRole("button", { name: "Undo: revised De Moivre's theorem today" }).click();
  await expect(page.getByTestId("coverage")).toHaveText("0");

  // OCR dates come built in (from Euly); Dan can change one.
  await page.getByRole("button", { name: /OCR Computer Science/ }).click();
  await expect(page.getByRole("button", { name: "Computer systems / 7 Jun" })).toBeVisible();
  await page.getByRole("button", { name: "Edit Computer systems date" }).click();
  await page.getByLabel("Date of Computer systems").fill("2027-06-08");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: "Computer systems / 8 Jun" })).toBeVisible();
});

test("the mapping screen has a clear way back to Academy", async ({ page }) => {
  await page.goto("/#/academy");
  await page.getByRole("button", { name: "Past papers →" }).click();
  await expect(page.getByText("Map a new paper")).toBeVisible();
  await page.getByRole("button", { name: "← Back to Academy" }).click();
  await expect(page.getByTestId("coverage")).toBeVisible();
});

test("overview: the strand filter keeps to Pure, Statistics or Mechanics", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-01-10T09:00:00Z") });
  await page.goto("/#/academy");
  await page.getByRole("button", { name: /AQA Maths/ }).click();
  const strand = page.getByRole("group", { name: "Strand" });
  await expect(strand.getByRole("button", { name: "All strands" })).toHaveAttribute("aria-pressed", "true");
  const all = await page.locator(".topic-list li").count();

  await strand.getByRole("button", { name: "Mechanics" }).click();
  await expect(page.getByRole("heading", { name: "Revise next / All papers / Mechanics" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Moments" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Integration" })).toHaveCount(0);
  const mech = await page.locator(".topic-list li").count();
  expect(mech).toBeGreaterThan(0);
  expect(mech).toBeLessThan(all);

  // Strand and paper scope combine: Paper 3 has no Mechanics, Paper 2 does.
  await page.getByRole("button", { name: /^Paper 2/ }).click();
  await expect(page.locator(".topic-list li")).toHaveCount(mech);
  await page.getByRole("button", { name: /^Paper 3/ }).click();
  await expect(page.locator(".topic-list li")).toHaveCount(0);

  // OCR's papers already split its content, so it has no strand filter.
  await page.getByRole("button", { name: /OCR Computer Science/ }).click();
  await expect(page.getByRole("group", { name: "Strand" })).toHaveCount(0);
});

test("links the revision Sheet and says what a sync did", async ({ page }) => {
  const url = "https://docs.google.com/spreadsheets/d/sheet-id-0123456789abcdef/edit";
  let sheet: object | null = null;
  await page.route("**/api/google/sheet", (r) => r.fulfill({ json: { configured: true, connected: true, allowed: true, sheet } }));
  await page.route("**/api/google/sheet/link", (r) => {
    expect(r.request().postDataJSON()).toEqual({ url });
    sheet = { title: "Revision", url, lastOk: T.getTime(), problem: null, skipped: ["Maths, row 9: Something else"] };
    return r.fulfill({ json: { ran: true, ticked: 12, removed: 0, written: 1 } });
  });
  await page.goto("/#/academy?google=connected");
  const panel = page.getByRole("region", { name: "Google Sheet" });
  await expect(panel.getByRole("status")).toHaveText("Google connected.");
  await expect(page).toHaveURL(/#\/academy$/);
  await panel.getByLabel("Google Sheet link").fill(url);
  await panel.getByRole("button", { name: "Link Sheet" }).click();
  await expect(panel.getByRole("status")).toHaveText("12 topics ticked from the Sheet, 1 row updated in the Sheet.");
  await expect(panel.getByRole("link", { name: "Revision" })).toHaveAttribute("href", url);
  await expect(panel.getByText("1 row not synced")).toBeVisible();
});
