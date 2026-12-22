import { expect, test } from "@playwright/test";

test("Sanctuary modes, subjects and motion", async ({page}) => {
  await page.addInitScript(()=>localStorage.setItem("entelechy.motion","system")); // follow the emulated system setting
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/#/sanctuary");
  const button = (name: string) => page.getByRole("button", {name, exact:true});
  await expect(button("90 min")).toBeVisible();
  const bounds=async()=>page.locator(".panel.focus,.focus .dial,.focus .controls").evaluateAll(nodes=>
    nodes.map(node=>{const {y,width,height}=node.getBoundingClientRect();return [y,width,height];}));
  await page.evaluate(()=>document.fonts.ready);
  await page.evaluate(()=>document.getAnimations().forEach(a=>{if((a as CSSAnimation).animationName==="machine-panel")a.finish();})); // measure the panels at rest
  const initial=await bounds();
  for(const mode of ["Stopwatch","Pomodoro","Timer"]){
    await button(mode).click();
    expect(await bounds()).toEqual(initial);
  }
  await button("90 min").click();
  await expect(page.getByRole("timer")).toHaveText("01:30:00");
  await button("Stopwatch").click();
  await expect(page.getByRole("timer")).toHaveText("00:00:00");
  await expect(page.getByLabel("Pause motion")).toHaveCount(0);
  const ring = page.locator(".dial .spin").first();
  await expect(ring).toHaveCSS("animation-name", "spin");
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(ring).toHaveCSS("animation-name", "none");
  await button("Add subject or activity").click();
  await page.getByLabel("Activity name").fill("Further Maths");
  await button("Chess colour").click();
  await expect(page.getByLabel("Colour",{exact:true})).toHaveValue("#ffc15a");
  await button("Save").click();
  await expect(page.locator(".dial .cap")).toHaveText("Further Maths");
  await button("Manage subjects and activities").click();
  await button("Edit Further Maths").click();
  await button("Cancel").click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("Pomodoro excludes pauses and breaks across 04:00", async ({page}) => {
  const time = Date.parse("2027-01-10T03:49:00Z");
  await page.clock.install({time});
  await page.goto("/#/sanctuary");
  const click = (name:string) => page.getByRole("button",{name,exact:true}).click();
  await page.clock.pauseAt(time + 60000);
  await click("Chess");
  await click("Pomodoro");
  await click("Start");
  await expect(page.getByTestId("active-activity")).toHaveText("Chess");
  await page.clock.fastForward(15 * 60000);
  await click("Pause");
  await expect(page.getByTestId("focus-today")).toHaveText("5m");
  await page.clock.fastForward(60000);
  await click("Resume");
  await expect(page.getByRole("button",{name:"Pause",exact:true})).toBeVisible();
  await page.clock.fastForward(10 * 60000);
  // Let IndexedDB deliver the round change before advancing the break.
  await expect(async () => {
    await page.clock.runFor(100);
    expect(await page.locator(".dial .mono").innerText()).toBe("Break");
  }).toPass({timeout: 5000});
  await expect(page.getByRole("timer")).toHaveText(/^00:0(5:00|4:59)$/);
  await click("Show intervals");
  await expect(page.locator(".day-track i")).toHaveCount(2);
  await page.clock.fastForward(5 * 60000);
  await expect(page.getByTestId("focus-today")).toHaveText("15m");
  await click("Start");
  await expect(page.getByRole("timer")).toHaveText("00:25:00");
});
