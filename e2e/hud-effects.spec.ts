import {expect,test} from "@playwright/test";

test("HUD responds to module changes and system motion settings",async({page})=>{
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/#/cockpit");
  await expect(page.locator(".reactor .hud-second")).toHaveCSS("animation-name","hud-tick");
  await page.goto("/#/sanctuary");
  await expect(page.locator(".module-lock span")).toHaveText(/Sanctuary/i);
  await page.getByRole("button",{name:"Start",exact:true}).click();
  const lamp=page.locator(".dial-light").first();
  await expect(lamp).toHaveCSS("animation-name","hud-live");
  await page.getByRole("button",{name:"Pause",exact:true}).click();
  await expect(lamp).not.toHaveCSS("animation-name","hud-live");
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(page.locator(".hud-sky i").first()).toHaveCSS("animation-name","none");
  await expect(page.locator(".dial .hud-second")).toHaveCSS("animation-name","none");
  await page.goto("/#/odyssey");
  await expect(page.locator(".module-transition")).toBeHidden();
});
