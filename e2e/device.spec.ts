import { expect, test } from "@playwright/test";

test("a paired device is listed and can revoke itself (review 006, M2)", async ({ page }) => {
  await page.goto("/#/device");
  await page.getByLabel("Device name").fill("Test laptop");
  await page.getByLabel("Passphrase").fill("e2e-pass");
  await page.getByRole("button", { name: "Pair" }).click();
  await expect(page.getByText(/^Synced /)).toBeVisible();

  const row = page.getByTestId("device-row").filter({ hasText: "Test laptop" });
  await expect(row).toContainText("this device");
  await row.getByRole("button", { name: "Revoke" }).click();
  await row.getByRole("button", { name: "Revoke this device" }).click();
  // Cut off at once: the pairing form comes back.
  await expect(page.getByRole("heading", { name: "Pair this device" })).toBeVisible();
});
