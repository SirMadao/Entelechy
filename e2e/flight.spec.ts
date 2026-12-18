import {test,expect} from "@playwright/test";

test("Launch sequence skips immediately and leaves deep links alone",async({page})=>{
  await page.goto("/#/cockpit");
  await expect(page.locator(".flight")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".flight")).toHaveCount(0);
  await page.goto("/#/sanctuary");
  await page.reload();
  await expect(page.locator(".dial")).toBeVisible();
  await expect(page.locator(".flight")).toHaveCount(0);
});
