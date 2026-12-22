import {expect,test} from "@playwright/test";

test("HUD responds to module changes and system motion settings",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("entelechy.motion","system")); // follow the emulated system setting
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
  // The page hears about the new setting on its next frame, so wait for it.
  await expect.poll(()=>page.locator(".top").evaluate(el=>getComputedStyle(el,"::after").animationName)).toBe("none");
  await expect(page.locator(".dial .hud-second")).toHaveCSS("animation-name","none");
  await page.goto("/#/odyssey");
  await expect(page.locator(".module-transition")).toBeHidden();
});

test("an achievement takes the stage before its notification",async({page})=>{
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.clock.install();
  await page.goto("/#/sanctuary");
  const click=(name:string)=>page.getByRole("button",{name,exact:true}).click();
  await click("Chess");
  await click("Start");
  await expect(page.getByTestId("active-activity")).toHaveText("Chess");
  await page.clock.fastForward(62*60000);
  await click("Finish");
  await expect(page.locator(".hud-award")).toBeVisible();
  await expect(page.locator(".od-toast")).toBeHidden();
  await expect(page.locator(".od-toast")).toBeVisible();
  await expect(page.locator(".hud-award")).toBeHidden();
});
