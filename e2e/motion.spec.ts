import { expect, test } from "@playwright/test";

test("Instruments rotate independently of module switches and honour reduced motion", async ({page})=>{
  await page.addInitScript(()=>localStorage.setItem("entelechy.motion","system")); // follow the emulated system setting
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/#/cockpit");
  for (const selector of [".badge .spin",".reactor .spin"]) {
    await expect(page.locator(selector).first()).toHaveCSS("animation-name","spin");
  }
  const mic=page.getByRole("button",{name:"Open Nexus"});
  if(await page.evaluate(()=>/iPhone|iPod/i.test(navigator.userAgent))){
  const centre=await mic.evaluate(el=>{
    const target=el.getBoundingClientRect(),icon=el.querySelector("svg")!.getBoundingClientRect();
    return Math.hypot(icon.x+icon.width/2-target.x-target.width/2,icon.y+icon.height/2-target.y-target.height/2);
  });
  expect(centre).toBeLessThan(1);
  } else await expect(mic).toHaveCount(0);
  expect(await page.locator(".top").evaluate(el=>getComputedStyle(el,"::after").animationName)).toBe("scan");
  await page.goto("/#/sanctuary");
  await expect(page.locator(".dial .spin").first()).toHaveCSS("animation-name","spin");
  await page.goto("/#/odyssey");
  await expect(page.locator(".od-orbit").first()).toHaveCSS("animation-name","od-spin");
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(page.locator(".od-orbit").first()).toHaveCSS("animation-name","none");
  await page.goto("/#/cockpit");
  await page.locator(".cockpit .badge").click();
  await expect(page.locator(".cockpit .badge .spin").first()).toHaveCSS("animation-name","none");
});

test("Effects keep running when Windows turns animation effects off, unless this device follows the system", async ({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/#/cockpit");
  await expect(page.locator(".badge .spin").first()).toHaveCSS("animation-name","spin");
  await expect(page.locator(".hud-sky i").first()).toHaveCSS("animation-name","packet-down");
  await page.goto("/#/device");
  const follow=page.getByRole("switch",{name:"Follow system Reduce Motion"});
  await expect(follow).not.toBeChecked();
  await follow.check();
  await expect(page.locator(".hud-sky i").first()).toHaveCSS("animation-name","none");
  await page.reload();
  await expect(follow).toBeChecked();
  await follow.uncheck();
  await expect(page.locator(".hud-sky i").first()).toHaveCSS("animation-name","packet-down");
});

test("Frame rate counter can be shown on this device", async ({page})=>{
  await page.goto("/#/device");
  const meter=page.getByRole("status",{name:"Frame rate"});
  await expect(meter).toHaveCount(0);
  await page.getByRole("switch",{name:"Show frame rate"}).check();
  await expect(meter).toContainText(/\d+ FPS · slowest \d+ ms · blocked \d+× \d+ ms/);
  await page.goto("/#/sanctuary");
  await expect(meter).toContainText("FPS");
  await page.reload();
  await expect(meter).toContainText("FPS");
});
