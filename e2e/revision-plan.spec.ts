import { expect, test } from "@playwright/test";

const M = "aqa-7357";
const file = {
  format: "entelechy-revision-plan", version: 1,
  weeks: [
    { start: "2027-04-05", title: "First week", items: [{ id: "a1", subject: M, title: "Proof and powers", topics: ["A1", "B1"] }] },
    { start: "2027-04-12", title: "Second week", note: "10 hours", items: [
      { id: "b1", subject: M, when: "Tue", title: "Surds and quadratics", topics: ["B2", "B3"] },
      { id: "b2", subject: M, when: "Fri", title: "Maths Paper 1", paper: "P1" },
      { id: "b3", subject: null, title: "Pack the calculator" },
    ] },
    { start: "2027-04-19", title: "Third week", items: [{ id: "c1", subject: M, title: "Circles", topics: ["C2"] }] },
  ],
};
const upload = (body: string) => ({ name: "plan.json", mimeType: "application/json", buffer: Buffer.from(body) });

test("a plan loads, its topics tick in Academy, and missed ones can be caught up", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-04-14T15:32:00Z") });
  await page.goto("/#/academy");
  const plan = page.getByRole("region", { name: "Revision plan" });
  await plan.getByLabel("Revision plan file").setInputFiles(upload("{}"));
  await expect(plan.getByRole("alert")).toContainText("plan.json is not a revision plan file");
  await plan.getByLabel("Revision plan file").setInputFiles(upload(JSON.stringify(file)));
  await expect(plan).toContainText("Second week");
  await expect(plan.getByRole("alert")).toHaveCount(0);
  await expect(plan.getByTestId("plan-week")).toHaveText("0 of 3 done · 10 hours");
  await expect(plan.getByTestId("plan-standing")).toContainText("2 topics behind");

  // The plan's tick is Academy's tick.
  await plan.getByRole("button", { name: "Mark done: Surds and quadratics" }).click();
  await expect(plan.getByTestId("plan-week")).toContainText("1 of 3 done");
  const topics = page.getByRole("group", { name: "Revision topics" });
  await expect(topics.getByRole("button", { name: /^Undo: revised / })).toHaveCount(2);
  await plan.getByRole("button", { name: "Undo: Surds and quadratics" }).click();
  await expect(topics.getByRole("button", { name: /^Undo: revised / })).toHaveCount(0);
  await plan.getByRole("button", { name: "Mark done: Pack the calculator" }).click();
  await expect(plan.getByTestId("plan-week")).toContainText("1 of 3 done");

  await plan.getByText("2 topics from earlier weeks").click();
  for (const b of await plan.getByRole("button", { name: /^Catch up: / }).all()) await expect(b).toBeEnabled();
  await plan.getByRole("button", { name: /^Catch up: Proof/ }).click();
  await plan.getByRole("button", { name: /^Catch up: Laws/ }).click();
  await expect(plan.getByTestId("plan-standing")).toContainText("On track");

  // Next week can be read but not ticked yet, and everything is still there after a reload.
  await plan.getByRole("button", { name: "Next week" }).click();
  await expect(plan.getByRole("button", { name: "Mark done: Circles" })).toBeDisabled();
  await page.reload();
  await expect(plan.getByTestId("plan-week")).toContainText("1 of 3 done");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
