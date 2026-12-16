import { expect, test, type Page } from "@playwright/test";

const T = new Date("2027-01-10T09:00:00Z");

async function mapPaper(page: Page, series: string, lines: string[]) {
  await page.getByLabel("Series").fill(series);
  const line = page.getByLabel("Add a part");
  for (const l of lines) {
    await line.fill(l);
    await line.press("Enter");
    await expect(line).toHaveValue("");
  }
  await page.getByRole("button", { name: "Save paper" }).click();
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
  await expect(page.getByRole("heading", { name: "Map a new paper" })).toBeVisible();

  // Suggestions: words find topics, arrows choose, Tab fills the code.
  const line = page.getByLabel("Add a part");
  await line.fill("1a 2 surds");
  await expect(page.getByRole("listbox", { name: "Matching topics" }).getByRole("option").first()).toContainText("B2");
  await line.press("Tab");
  await expect(line).toHaveValue("1a 2 B2");
  await line.press("Enter");
  // A later part of the same question inherits the topic.
  await line.fill("1b 3");
  await line.press("Enter");
  await line.fill("2 5 integration by parts");
  await line.press("Enter");
  // Mistakes are explained, and the line is kept to fix.
  await line.fill("3 four vectors");
  await line.press("Enter");
  await expect(page.getByRole("alert")).toContainText("Marks must be a whole number");
  await line.fill("3 4 quadratics");
  await line.press("Enter");
  await expect(page.getByText("4 parts · 14 marks")).toBeVisible();
  await page.getByLabel("Series").fill("June 2023");
  await page.getByRole("button", { name: "Save paper" }).click();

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
