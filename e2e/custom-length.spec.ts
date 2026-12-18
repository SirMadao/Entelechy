import { test, expect } from "@playwright/test";

test("custom timer validates, persists and needs no dropdown", async ({ page }) => {
  await page.goto("/#/sanctuary");
  const field = page.getByLabel("Custom length");
  const start = page.getByRole("button", { name: "Start", exact: true });
  for (const invalid of ["0", "601", "wrong"]) {
    await field.fill(invalid);
    await expect(start).toBeDisabled();
  }
  for (const value of ["1h30", "1:30", "45"]) {
    await field.fill(value);
    await expect(page.getByText((value === "45" ? "45" : "90")+" minute session")).toBeVisible();
  }
  await start.click();
  await expect(page.getByText("45 minute session")).toBeVisible();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(field).toBeVisible();
  await page.reload();
  await expect(field).toHaveValue("45");
  await expect(page.locator(".mode-switch select")).toHaveCount(0);
  await field.fill("25");
  await expect(field).toHaveValue("25");
});
