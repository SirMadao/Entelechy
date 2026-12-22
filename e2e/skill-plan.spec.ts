import { expect, test } from "@playwright/test";

const step = (n: number) => ({ goal: `Goal ${n}`, practice: `Practice ${n}`, test: `Test ${n}` });
const file = {
  format: "entelechy-week", version: 1, activities: [], days: [],
  tracks: [{
    id: "01a29f44-0000-7000-8000-000000000001", name: "Pottery", order: 0, start: "2027-04-12", lightWeek: null,
    steps: [{ ...step(1), resource: { name: "Clay guide", url: "https://example.com/clay" } }, step(2)], light: step(0),
  }],
};

test("a skill plan loads, a pass is kept, and the mock week can be moved", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-04-14T15:32:00Z") });
  await page.goto("/#/chronos");
  await expect(page.locator(".skill-plan")).toHaveCount(0);
  await page.getByLabel("Routine file").setInputFiles({ name: "r.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
  const card = page.getByRole("article", { name: "Pottery" });
  await expect(card).toContainText("Step 1 of 2");
  await expect(card).toContainText("Goal 1");
  await expect(card.getByRole("link", { name: "Clay guide" })).toHaveAttribute("href", "https://example.com/clay");
  await card.getByRole("button", { name: "Passed the Pottery test" }).click();
  await expect(card).toContainText("The next step opens on Monday");
  await page.reload();
  await expect(card).toContainText("The next step opens on Monday");
  await page.getByLabel("Mock week").selectOption({ label: "Mon 12 Apr" });
  await expect(card).toContainText("Light week");
  await page.getByLabel("Mock week").selectOption({ label: "None" });
  await card.getByRole("button", { name: "Undo the Pottery pass" }).click();
  await expect(card).toContainText("Step 1 of 2");
});
