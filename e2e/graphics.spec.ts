import { test, expect } from "@playwright/test";

test("graphics persist locally and reduced motion wins", async ({page})=>{
  await page.goto("/#/device");
  await expect(page.getByRole("radio",{name:"Balanced"})).toBeChecked();
  await page.getByRole("radio",{name:"Performance"}).check();
  await page.reload();
  await expect(page.getByRole("radio",{name:"Performance"})).toBeChecked();
  await page.goto("/#/cockpit");
  await expect(page.locator(".reactor .vortex")).toHaveCSS("animation-play-state","paused");
  await page.goto("/#/device");
  await page.getByRole("radio",{name:"Cinematic"}).check();
  await page.getByRole("switch",{name:"Reduce Motion",exact:true}).check();
  await page.goto("/#/cockpit");
  await expect(page.locator(".module-transition")).toHaveCount(0);
  await expect(page.locator(".reactor .vortex")).toHaveCSS("animation-name","none");
});
