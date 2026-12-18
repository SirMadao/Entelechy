import { test, expect } from "@playwright/test";

test("a completed window and the next plan appear on Cockpit", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-04-14T15:32:00Z") });
  for (const [name, time] of [["Chess", "10:00"], ["Piano", "18:00"]] as const) {
    await page.goto("/#/chronos");
    await page.getByRole("option", { name: new RegExp(name) }).click();
    await page.getByLabel("Start", { exact: true }).fill(time);
    await page.getByRole("button", { name: "Save block" }).click();
    await expect(page.locator(".toast")).toContainText("saved");
    await page.goto("/");
  }
  const recap = page.getByRole("region", { name: "Learning recap" });
  await expect(recap).toContainText("Chess");
  await expect(recap).toContainText("Piano");
});
