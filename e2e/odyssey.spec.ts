import { expect, test } from "@playwright/test";

test("weekly slots, pinned title and Cockpit survive reloads", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-04-14T15:32:00Z"));
  await page.goto("/#/odyssey");
  const accept = page.getByRole("button", { name: "Accept quest" });
  for (let n = 1; n <= 3; n++) {
    await accept.first().click();
    await expect(page.getByText(n + " / 3 accepted")).toBeVisible();
  }
  await expect(accept).toHaveCount(0);
  await page.getByRole("button", { name: "Drop quest" }).first().click();
  await expect(page.getByText("2 / 3 accepted")).toBeVisible();
  await page.getByRole("link", { name: "Titles", exact: true }).click();
  await page.getByRole("button", { name: "Pin current title" }).click();
  await expect(page.getByRole("button", { name: "Equipped" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Equipped" })).toBeVisible();
  await page.goto("/#/cockpit");
  await expect(page.locator(".quest-summary .od-meter")).toHaveCount(2);
  await expect(page.locator(".worn-title")).toBeVisible();
});

test("a finished session links to First Light without replay on reload", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-04-14T15:32:00Z") });
  await page.goto("/#/sanctuary");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.goto("/#/cockpit");
  // Cockpit must have opened first, or it rightly asks about a session left for ten minutes.
  await expect(page.getByRole("button", { name: "End", exact: true })).toBeVisible();
  await page.clock.fastForward(600000);
  await page.getByRole("button", { name: "End", exact: true }).click();
  await page.locator(".od-toast a").filter({ hasText: "First Light" }).click();
  await expect(page.getByText(/Focus session ·/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Focus session ·/)).toBeVisible();
  await expect(page.locator(".od-toast")).toHaveCount(0);
});
