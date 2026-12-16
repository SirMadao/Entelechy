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
  // The draft survives a reload until it is saved.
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

test("import revision dates from a Sheet tab downloaded as CSV", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-01-10T09:00:00Z") });
  await page.goto("/#/academy");
  await page.getByRole("button", { name: "Import from Sheet" }).click();
  const csv = [
    "OCR A Level Computer Science (H446),,,",
    "Ref,Topic,Last Reviewed,Days Since",
    "\"Paper 1, 1.1: Processors\",,,",
    "1.1.1,\"CPU components: ALU, CU, registers, buses\",9/8/26,129",
    "1.1.1,Fetch-decode-execute cycle,20/12/26,21",
    "1.4.2,\"Stacks, queues and linked lists\",,",
  ].join("\n");
  await page.getByLabel("Sheet CSV file").setInputFiles({ name: "cs.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  // The file names its subject, so the overview switches to it.
  await expect(page.getByRole("button", { name: /OCR Computer Science/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("import-summary")).toContainText("2 rows with a date, 1 topic to mark revised");
  await page.getByRole("button", { name: "Import 1 topic" }).click();
  await expect(page.getByText("Imported 1 topic as revised.")).toBeVisible();
  await expect(page.getByTestId("coverage")).toHaveText("1");
  await page.getByRole("button", { name: /^Recent/ }).click();
  await expect(page.locator(".topic-list li")).toHaveCount(0); // 21 days ago is not recent
  await page.getByRole("button", { name: /^Stale/ }).click();
  await expect(page.locator(".topic-list li")).toContainText(["Structure and function of the processor"]);
});

test("the mapping screen has a clear way back to Academy", async ({ page }) => {
  await page.goto("/#/academy");
  await page.getByRole("button", { name: "Past papers →" }).click();
  await expect(page.getByText("Map a new paper")).toBeVisible();
  await page.getByRole("button", { name: "← Back to Academy" }).click();
  await expect(page.getByTestId("coverage")).toBeVisible();
});

test("one file can hold several Sheet tabs", async ({ page }) => {
  await page.goto("/#/academy");
  await page.getByRole("button", { name: "Import from Sheet" }).click();
  const csv = [
    "AQA A Level Maths (7357),,", "Ref,Topic,Last Reviewed", "B,Surds and rationalising denominators,9/9/25",
    "OCR A Level Computer Science (H446),,", "Ref,Topic,Last Reviewed", "1.4.2,\"Stacks, queues and linked lists\",1/12/26",
  ].join("\n");
  await page.getByLabel("Sheet CSV file").setInputFiles({ name: "all.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByTestId("import-summary")).toHaveCount(2);
  await page.getByRole("button", { name: "Import 2 topics" }).click();
  await expect(page.getByText("Imported 2 topics as revised.")).toBeVisible();
});
