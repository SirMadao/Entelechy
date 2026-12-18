import { expect, test, type Page } from "@playwright/test";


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

test("mark, explain and skip without horizontal scrolling", async ({ page }) => {
  await page.goto("/#/academy");
  await page.getByRole("button", { name: "Past papers →" }).click();
  await mapPaper(page, "June 2023", ["1 3 surds", "2 5 integration by parts"]);
  await page.getByRole("radio", { name: "Timed", exact: true }).click();
  await page.getByRole("button", { name: "Start marking" }).click();
  await page.getByLabel(/^Score for /).first().fill("1");
  const reason = page.getByLabel(/^Why marks were lost/);
  await reason.selectOption({ label: "Ran out of time" });
  await page.getByRole("button", { name: "Skip 2", exact: true }).click();
  await expect(page.locator(".mark-save")).toContainText("2 / 2 marked");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Save paper" }).click();
  await expect(page.getByTestId("draft-state")).toHaveText("Saved");
});
