import {test,expect} from "@playwright/test";

test("Module switch animation runs only across modules",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("entelechy.motion","system")); // follow the emulated system setting
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/#/athlete");
  await page.getByRole("button",{name:"Football",exact:true}).click();
  await expect(page.locator(".module-transition")).toHaveCount(0);
  await page.goto("/#/odyssey");
  const cue = page.locator(".module-transition");
  await expect(cue.locator(".module-lock span")).toHaveText("Odyssey");
  await expect(cue).toHaveCSS("pointer-events","none");
  await expect(cue.locator(".module-reticle")).toHaveCount(2);
  await expect(cue.locator(".module-door")).toHaveCount(2);
  await expect(cue.locator(".module-door").first()).toHaveCSS("animation-delay","0s");
  await expect(cue).toHaveCount(0);
  await expect(page.locator(".top h1")).toHaveCSS("animation-name","machine-slide");
  await expect(page.locator(".top-scan")).toHaveCSS("animation-delay","0s");
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(page.locator("html")).toHaveAttribute("data-motion","reduced");
  await page.goto("/#/athlete");
  await expect(page.locator(".module-transition")).toHaveCount(0);
  await expect(page.locator(".top h1")).toHaveCSS("animation-name","none");
  await expect(page.locator(".top-scan")).toHaveCSS("animation-name","none");
});

test("Athlete awards have eleven distinct drawings",async({page})=>{
  await page.goto("/#/odyssey");
  const paths=new Set<string|null>();
  for(const [tab,names] of [
    ["Titles",["Athlete","Iron Body","Squad Player","First Teamer","Club Legend","Measured","Data-Driven Athlete"]],
    ["Achievements",["First Whistle","Ever Present","Benchmark","Lab Rat"]]
  ] as const){
    await page.getByRole("navigation",{name:"Odyssey"}).getByText(tab,{exact:true}).click();
    for(const name of names){
      const heading=page.locator("h3").filter({hasText:new RegExp("^"+name+"$")}).first();
      const icon=heading.locator("..").locator(".insignia").first();
      paths.add(await icon.locator("path").last().getAttribute("d"));
    }
  }
  expect(paths.size).toBe(11);
});

test("Odyssey opens without delaying the header", async({page})=>{
  await page.goto("/#/cockpit");
  const link=page.getByRole("link",{name:"Odyssey →",exact:true});
  await expect(link).toHaveClass(/button/);
  await link.click();
  await expect(page.locator(".top h1")).toHaveText("Odyssey");
  await expect(page.locator(".top h1")).toHaveCSS("animation-delay","0s");
  await expect(page.locator(".od-profile")).toHaveCSS("animation-name","none");
});


test("quick module changes replace the doors and lite mode keeps only the nameplate", async ({page})=>{
  await page.goto("/#/cockpit");
  await expect(page.locator(".level")).toBeVisible();
  await page.goto("/#/odyssey");
  await expect(page.locator(".module-door")).toHaveCount(2);
  await page.goto("/#/athlete");
  await expect(page.locator(".module-lock span")).toHaveText("Athlete");
  await expect(page.locator(".module-door")).toHaveCount(2);
  await page.evaluate(()=>document.documentElement.dataset.lite="");
  await expect(page.locator(".module-door").first()).toBeHidden();
  await expect(page.locator(".module-reticle").first()).toBeHidden();
  await expect(page.locator(".module-lock")).toBeVisible();
  await expect(page.locator(".module-transition")).toHaveCount(0);
});
