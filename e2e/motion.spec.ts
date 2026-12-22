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
  expect(await page.locator(".top").evaluate(el=>getComputedStyle(el,"::after").animationName)).toMatch(/^scan/);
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
  const sweep=()=>page.locator(".top").evaluate(el=>getComputedStyle(el,"::after").animationName);
  await page.goto("/#/cockpit");
  await expect(page.locator(".badge .spin").first()).toHaveCSS("animation-name","spin");
  await expect.poll(sweep).toMatch(/^scan/);
  await page.goto("/#/device");
  const follow=page.getByRole("switch",{name:"Follow system Reduce Motion"});
  await expect(follow).not.toBeChecked();
  await follow.check();
  await expect.poll(sweep).toBe("none");
  await page.reload();
  await expect(follow).toBeChecked();
  await follow.uncheck();
  await expect.poll(sweep).toMatch(/^scan/);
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

test("Screens rest once they have arrived, and a slow device gets a lighter mode", async ({page})=>{
  await page.emulateMedia({reducedMotion:"no-preference"});
  // One endless animation, however small, makes the whole window redraw on every frame.
  const endless=()=>page.evaluate(()=>document.getAnimations().filter(a=>a.playState==="running" && a.effect?.getComputedTiming().iterations===Infinity).map(a=>(a as CSSAnimation).animationName));
  for(const route of ["chronos","academy","sanctuary","device"]){
    await page.goto("/#/"+route);
    await expect(page.locator(".shell .panel").first()).toBeVisible();
    await expect.poll(endless).toEqual([]);
  }
  await page.goto("/#/cockpit");
  const ring=page.locator(".reactor .spin").first();
  await expect(ring).toHaveCSS("animation-play-state","running");
  await page.evaluate(()=>{document.documentElement.dataset.lite="";});
  await expect(ring).toHaveCSS("animation-play-state","paused");
});
