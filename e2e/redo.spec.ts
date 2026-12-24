import { expect, test } from "@playwright/test";

test("a paper shows its standard, and lost marks come back to redo a week later", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-01-10T09:00:00Z") });
  await page.goto("/#/academy");
  await page.getByRole("button", { name: "Past papers →" }).click();
  await page.getByLabel("Question for new part").last().focus();
  for (const line of ["1 40 surds", "2 40 integration by parts", "3 20 quadratic"]) {
    await page.keyboard.type(line);
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Question for new part").last()).toBeFocused();
  }
  await page.getByLabel("Series").fill("June 2023");
  await page.getByRole("button", { name: "Save mapping" }).click();
  await page.getByRole("button", { name: "Start marking" }).click();
  await page.getByLabel(/^Score for /).first().focus();
  for (const score of ["40", "20", "15"]) {
    await page.keyboard.type(score);
    await page.keyboard.press("Enter");
  }
  await expect(page.getByTestId("draft-state")).toHaveText("Saved");
  // 75 on AQA Paper 1, June 2023: A from 65, A* from 82.
  await expect(page.getByTestId("paper-grade")).toContainText("A standard in June 2023");
  await expect(page.getByTestId("paper-grade")).toContainText("7 more marks for A*");

  // Nothing is due on the day. A week later both questions are, the most marks lost first.
  await page.getByRole("button", { name: "← Overview" }).click();
  await expect(page.getByTestId("redo-next")).toContainText("in 7 days");
  await page.clock.setSystemTime(new Date("2027-01-17T09:00:00Z"));
  await page.reload();
  const due = page.getByTestId("redo-due").getByRole("listitem");
  await expect(due).toHaveCount(2);
  await expect(due.first()).toContainText("Q2");
  await expect(due.first()).toContainText("lost 20 of 40");

  await due.first().getByRole("button", { name: /^Got it/ }).click();
  await expect(due).toHaveCount(1);
  await page.getByRole("button", { name: /^Undo: .* question 2$/ }).click();
  await expect(due).toHaveCount(2);
  await due.first().getByRole("button", { name: /^Got it/ }).click();
  await due.first().getByRole("button", { name: /^Not yet/ }).click();
  await expect(due).toHaveCount(0);

  // Kept after a reload: the wrong one is back in a week, the right one in three.
  await page.reload();
  await expect(page.getByTestId("redo-next")).toContainText("question 3, in 7 days");
  await page.clock.setSystemTime(new Date("2027-01-24T09:00:00Z"));
  await page.goto("/#/");
  await page.reload();
  await expect(page.getByTestId("redos-due")).toHaveText("1 past-paper question to redo");
});
