import { expect, test } from "@playwright/test";

test("interface sounds require opt-in, remember it and stop when disabled", async ({page}) => {
  await page.addInitScript(() => {
    const original = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      const root = document.documentElement;
      root.dataset.tones = String(Number(root.dataset.tones || 0) + 1);
      return original.call(this);
    };
  });
  await page.goto("/#/device");
  const toggle = page.getByRole("switch", { name: "Play interface sounds" });
  const preview = page.getByRole("button", { name: "Preview XP chime" });
  await expect(toggle).not.toBeChecked();
  await expect(preview).toBeDisabled();
  await toggle.check();
  await expect(page.locator("html")).toHaveAttribute("data-tones", "2");
  await preview.click();
  await expect(page.locator("html")).toHaveAttribute("data-tones", "5");
  await page.reload();
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  await expect(preview).toBeDisabled();
  await expect(page.locator("html")).not.toHaveAttribute("data-tones", /.+/);
});
