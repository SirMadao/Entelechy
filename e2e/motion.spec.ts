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
  expect(await page.locator(".top-scan").evaluate(el=>getComputedStyle(el).animationName)).toBe("top-scan");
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
  const sweep=()=>page.locator(".top-scan").evaluate(el=>getComputedStyle(el).animationName);
  await page.goto("/#/cockpit");
  await expect(page.locator(".badge .spin").first()).toHaveCSS("animation-name","spin");
  await expect.poll(sweep).toBe("top-scan");
  await page.goto("/#/device");
  const follow=page.getByRole("switch",{name:"Follow system Reduce Motion"});
  await expect(follow).not.toBeChecked();
  await follow.check();
  await expect.poll(sweep).toBe("none");
  await page.reload();
  await expect(follow).toBeChecked();
  await follow.uncheck();
  await expect.poll(sweep).toBe("top-scan");
});

test("When animations are off, every module says so and can turn them back on", async ({page,isMobile})=>{
  await page.goto("/#/device");
  const off=page.getByText("Animations are off");
  await expect(page.locator(".shell .panel").first()).toBeVisible();
  await expect(off).toHaveCount(0);
  await page.getByRole("switch",{name:"Reduce Motion",exact:true}).check();
  await page.goto("/#/cockpit");
  await expect(page.locator(".badge .spin").first()).toHaveCSS("animation-name","none");
  if(isMobile) await page.getByRole("button",{name:"Modules"}).first().click();
  await expect(off.filter({visible:true})).toHaveCount(1);
  await page.getByRole("button",{name:"Turn on"}).filter({visible:true}).click();
  await expect(off).toHaveCount(0);
  await expect(page.locator(".badge .spin").first()).toHaveCSS("animation-name","spin");
  await page.reload();
  await expect(page.locator(".badge .spin").first()).toHaveCSS("animation-name","spin");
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

test("Nothing waits in view or jumps when a module opens", async ({page})=>{
  await page.goto("/#/chronos");
  await expect(page.locator(".shell .panel").first()).toBeVisible();
  const arrival=await page.evaluate(async()=>{
    location.hash="#/cockpit";
    const root=document.documentElement;
    while(!root.dataset.arriving || !document.querySelector(".cockpit")) await new Promise(requestAnimationFrame);
    const entrances=new Set(["top-scan","edge-once","machine-slide","chromatic","machine-panel","hud-fill","machine-charge","week-rise"]);
    const running=document.getAnimations().filter((a):a is CSSAnimation=>a instanceof CSSAnimation && entrances.has(a.animationName));
    const light=running.find(a=>a.animationName==="top-scan")!;
    light.pause(); light.currentTime=0;
    const waiting=getComputedStyle(document.querySelector(".top-scan")!).opacity;
    const timing=light.effect!.getTiming();
    light.finish();
    // The divider is ambient and never holds the doors open.
    const last=Math.max(...running.filter(a=>a!==light).map(a=>Number(a.effect!.getComputedTiming().endTime)));
    return {waiting, last, passes: timing.iterations, duration: timing.duration};
  });
  expect(arrival.passes).toBe(4);
  expect(arrival.duration).toBe(5000);
  expect(arrival.waiting).toBe("0");
  expect(arrival.last).toBeLessThan(1700); // when ModuleTransition drops the delay
  // In the lighter mode the light rests at the far end instead of parking at the start.
  await page.evaluate(()=>{document.documentElement.dataset.lite="";});
  const gap=await page.locator(".top").evaluate(el=>el.getBoundingClientRect().right-el.querySelector(".top-scan")!.getBoundingClientRect().right);
  expect(Math.abs(gap)).toBeLessThan(2);
});

test("A new module stays behind black until the doors have met", async ({page})=>{
  await page.goto("/#/chronos");
  await expect(page.locator(".shell .panel").first()).toBeVisible();
  const seen=await page.evaluate(async()=>{
    const root=document.documentElement, frame=()=>new Promise(requestAnimationFrame);
    const opacity=()=>Number(getComputedStyle(document.querySelector(".module-transition")!,"::before").opacity);
    location.hash="#/academy";
    while(!root.dataset.switching) await new Promise(r=>setTimeout(r));
    const cover=getComputedStyle(document.querySelector(".module-black")!).display, during=document.title;
    while(!document.querySelector(".module-transition")) await frame();
    const uncovered=!("switching" in root.dataset);
    const moving=document.getAnimations().filter((a):a is CSSAnimation=>a instanceof CSSAnimation && ["module-black","module-split"].includes(a.animationName));
    const at=(share:number)=>{moving.forEach(a=>{a.pause();a.currentTime=share*Number(a.effect!.getComputedTiming().endTime);});return opacity();};
    const gap=()=>{const [left,right]=[...document.querySelectorAll(".module-door")].map(d=>d.getBoundingClientRect());return right!.left-left!.right;};
    const closing=[0,.1,.2,.3].map(at);
    at(.38); const met=gap();
    return {cover,during,uncovered,closing,met,opening:at(.6)};
  });
  expect(seen.cover).toBe("block");
  expect(seen.during).toContain("Chronos"); // black comes before the new module is drawn
  expect(seen.uncovered).toBe(true);
  expect(seen.closing).toEqual([1,1,1,1]);
  expect(Math.abs(seen.met)).toBeLessThan(2);
  expect(seen.opening).toBe(0);
});
