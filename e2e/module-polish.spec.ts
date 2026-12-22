import {test,expect} from "@playwright/test";

test("Module switch animation runs only across modules",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("entelechy.motion","system")); // follow the emulated system setting
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/#/athlete");
  await page.getByRole("button",{name:"Football",exact:true}).click();
  await expect(page.locator(".module-transition")).toHaveCount(0);
  await page.goto("/#/odyssey");
  const overlay=page.locator(".module-transition");
  await expect(overlay).toHaveText("Odyssey");
  await expect(overlay).toHaveCount(0);
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(page.locator("html")).toHaveAttribute("data-motion","reduced");
  await page.goto("/#/athlete");
  await expect(overlay).toHaveCSS("display","none");
  await expect(overlay.locator("span")).toBeHidden();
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

test("Odyssey shortcut covers the destination before the title appears", async({page})=>{
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/#/cockpit");
  const link=page.getByRole("link",{name:"Odyssey →",exact:true});
  await expect(link).toHaveClass(/button/);
  const covered=await link.evaluate(a=>{
    (a as HTMLElement).click();
    return getComputedStyle(document.documentElement,"::after").backgroundColor;
  });
  expect(covered).toBe(await page.locator(".module-transition .gate-top").evaluate(el=>getComputedStyle(el).backgroundColor));
  const overlay=page.locator(".module-transition");
  await expect(overlay).toHaveCSS("pointer-events","none");
  await expect(overlay).toHaveCSS("animation-duration","0.64s");
  // The plates start parting within a quarter of a second.
  await expect(overlay.locator(".gate-top")).toHaveCSS("animation-delay","0.24s");
  await expect(overlay).toHaveCount(0);
});
