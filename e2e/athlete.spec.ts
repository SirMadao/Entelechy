import { test, expect, type Page } from "@playwright/test";

const button = (p: Page, name: string) => p.locator(".ath").getByRole("button", {name, exact:true});
async function save(p: Page) {
  await button(p,"Save").click();
  await expect(p.getByRole("dialog")).toHaveCount(0);
}
async function fits(p: Page) {
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
test.beforeEach(async ({page}) => {
  await page.addInitScript(()=>localStorage.setItem("entelechy.motion","system")); // follow the emulated system setting
  await page.goto("/#/athlete");
  await expect(button(page,"Football")).toBeVisible();
});

test("Edit and play stretches, then trace a workout PB", async ({page:p}) => {
  await button(p,"Edit routine").first().click();
  await p.getByLabel("Move 1",{exact:true}).fill("Shoulder rolls");
  await save(p);
  await button(p,"Start morning").click();
  await expect(p.locator(".ath-player")).toContainText("Shoulder rolls");
  await button(p,"Pause").click();
  await button(p,"Stop").click();
  await button(p,"Workouts").click();
  await button(p,"Log workout").click();
  await p.getByLabel("Exercise name").fill("Push-ups");
  await p.getByLabel("Reps").fill("35");
  await save(p);
  const card = p.locator("article").filter({hasText:"Max push-ups"});
  await expect(card).toContainText("Best 35");
  await card.locator("summary").click();
  await expect(card.getByText("Edit result")).toHaveCount(0);
  await card.getByText("View workout").click();
  await expect(p.locator("article[id^=workout-]")).toBeFocused();
  await fits(p);
});

test("Custom athletics test, records and axis detail", async ({page:p}) => {
  await button(p,"Athletics").click();
  await button(p,"Add a test").click();
  await p.getByLabel("Test name").fill("Hops");
  await p.getByLabel("Target").fill("40");
  await save(p);
  const card = p.locator("article").filter({hasText:"Hops"});
  for (const score of ["10","20"]) {
    await card.getByText("Log result").click();
    await p.locator('input[name=value]').fill(score);
    await save(p);
  }
  await expect(card).toContainText("New PB");
  const axis=p.locator(".ath-axis").first();
  await axis.hover();
  await expect(axis).toHaveCSS("box-shadow","none");
  await axis.click();
  await expect(axis).toHaveAttribute("aria-pressed","true");
  await expect(p.locator(".ath-radar")).toContainText("Hops");
  await p.getByText("All scores",{exact:true}).click();
  await expect(p.locator(".ath-axis")).toHaveCount(5);
  await expect(p.locator(".ath-breakdown dt")).toHaveCount(5);
  await p.emulateMedia({reducedMotion:"no-preference"});
  await expect(p.locator(".ath-scan")).toHaveCSS("animation-name","athlete-turn");
  const centre = await p.locator(".ath-orbit").evaluate(el => {
    const rotation = el.getAnimations()[0]!;
    rotation.pause();
    rotation.currentTime = 8000;
    const ring = el.getBoundingClientRect();
    const chart = el.closest("svg")!.getBoundingClientRect();
    return Math.hypot(ring.x+ring.width/2-chart.x-chart.width/2, ring.y+ring.height/2-chart.y-chart.height/2);
  });
  expect(centre).toBeLessThan(1);
  await p.emulateMedia({reducedMotion:"reduce"});
  await expect(p.locator(".ath-scan")).toBeHidden();
  await expect(p.locator(".ath-radar")).toContainText("Hops");
  await expect(p.locator(".ath-tests section").last()).toContainText("Hops");
  await card.locator("summary").click();
  await card.getByText("Edit result").first().click();
  await p.locator('input[name=value]').fill("25");
  await save(p);
  await expect(card).toContainText("25");
  await fits(p);
});

test("Football season, recovery and saving a formation", async ({page:p}) => {
  await button(p,"Football").click();
  await button(p,"Log match").click();
  await p.getByLabel("Opponent",{exact:true}).fill("Town");
  await p.getByLabel("Minutes").fill("75");
  await save(p);
  await expect(button(p,"Edit match")).toBeVisible();
  await button(p,"Add entry").click();
  await p.getByLabel("Energy").fill("4");
  await p.getByLabel("Soreness").fill("2");
  await save(p);
  await expect(button(p,"Edit entry")).toBeVisible();
  await button(p,"Add teammate").click();
  await expect(p.locator(".token").first()).toHaveText("1");
  await p.getByLabel("Shirt number").fill("8");
  const t = p.locator(".token").first();
  const before = await t.getAttribute("style");
  await t.press("Shift+ArrowRight");
  await expect(t).not.toHaveAttribute("style",before!);
  await button(p,"Add opponent").click();
  await expect(p.locator(".token").last()).toHaveText("1");
  await button(p,"Add ball").click();
  await expect(p.locator(".token").last()).toHaveText("");
  await button(p,"Full pitch").click();
  await button(p,"4-3-3").click();
  await expect(p.locator(".token")).toHaveCount(13);
  await expect(t).toHaveCSS("border-radius","50%");
  await button(p,"Clear board").click();
  await expect(p.locator(".token")).toHaveCount(0);
  await expect(button(p,"Full pitch")).toHaveAttribute("aria-pressed","true");
  await button(p,"Undo clear").click();
  await expect(p.locator(".token")).toHaveCount(13);
  await p.getByLabel("Board name").fill("High press");
  await button(p,"Save board").click();
  await expect(button(p,"High press")).toBeVisible();
  await p.reload();
  await button(p,"Football").click();
  await button(p,"High press").click();
  await expect(p.locator(".token")).toHaveCount(13);
  await fits(p);
});

test("Recommended routines and remembered custom guide",async ({page:p})=>{
  await expect(p.locator(".ath")).toContainText("Recommended · 18 moves");
  for(const i of [1,0]){
    await button(p,"Edit routine").nth(i).click();
    await expect(p.getByRole("button",{name:/^(Original|Athlete|Hybrid) ·/})).toHaveCount(0);
    await p.getByLabel("Move 1",{exact:true}).fill("Changed");
    await button(p,i?"Recommended · 15:00":"Recommended · 10:00").click();
    await expect(p.getByRole("dialog")).toContainText(i?"24 moves · 15:00":"18 moves · 10:00");
    await expect(p.getByLabel("Move 1",{exact:true})).toHaveValue("Neck rolls");
    if(i){await button(p,"Cancel").click();continue;}
    const name=p.getByLabel("Move 1",{exact:true});
    await name.fill("cat cow");
    await expect(p.getByText("Preview Cat-cow").first()).toBeVisible();
    await name.fill("Dan's opener");
    await p.locator(".pose-picker select").first().selectOption("Cat-cow");
    await save(p);
  }
  await p.reload();
  await button(p,"Start morning").click();
  await expect(p.getByRole("img",{name:"Cat-cow demonstration"})).toBeVisible();
  await button(p,"Pause").click();
  await expect(p.locator(".stretch-dial")).toContainText("Paused");
  await fits(p);
});

test("Live stretch arc freezes on pause and the head moves independently",async ({page:p})=>{
  await p.emulateMedia({reducedMotion:"no-preference"});
  await button(p,"Edit routine").first().click();
  await p.getByLabel("Move 1",{exact:true}).fill("Neck rolls");
  await save(p);
  await button(p,"Start morning").click();
  await expect(p.locator(".pose-head animateTransform")).toHaveCount(1);
  const arc=p.locator(".dial-arc");
  const start=await arc.getAttribute("stroke-dashoffset");
  await expect(arc).not.toHaveAttribute("stroke-dashoffset",start!);
  await button(p,"Pause").click();
  const frozen=await arc.getAttribute("stroke-dashoffset");
  await p.waitForTimeout(350);
  await expect(arc).toHaveAttribute("stroke-dashoffset",frozen!);
  await button(p,"Resume").click();
  await expect(arc).not.toHaveAttribute("stroke-dashoffset",frozen!);
  await fits(p);
});

test("Launch stretches and workouts from today",async({page:p})=>{
  await p.goto("/#/cockpit");
  const panel=p.getByRole("region",{name:"Athlete today"});
  await panel.getByText("Start night").click();
  await button(p,"Skip").click();
  await expect(p.locator(".ath-player")).toContainText("Move 2");
  await button(p,"Tick off").click();
  await expect(p.locator(".ath-credit")).toHaveText("+10 XP");
  await p.goto("/#/cockpit");
  await expect(panel).toContainText("Night stretches · Done");
  await panel.getByText("Log workout").click();
  await expect(p.getByRole("dialog",{name:"Log workout"})).toBeVisible();
});

test("Filter and reorder a routine",async({page:p})=>{
  await button(p,"Night").click();
  await button(p,"Edit routine").click();
  const second=await p.getByLabel("Move 2",{exact:true}).inputValue();
  await button(p,"Move 2 up").click();
  await save(p);
  await button(p,"Start night").click();
  await expect(p.locator(".ath-player strong")).toHaveText(second);
});

test("Start a hybrid plan session with targets and tick it off the week",async({page:p})=>{
  // A Wednesday: on the day it is planned for, Legs also has a button at the top.
  await p.clock.setFixedTime(new Date("2027-04-14T15:32:00Z"));
  await p.reload();
  await button(p,"Workouts").click();
  const plan=p.locator(".ath-plan");
  await expect(plan).toContainText("Your week");
  await expect(plan.locator(".ath-week li")).toHaveCount(7);
  await expect(plan.locator(".ath-week li").nth(5)).toContainText("Easy aerobic run");
  await expect(plan.locator(".ath-week li").nth(6)).toContainText("Football");
  await plan.locator("summary").click();
  await plan.getByRole("button",{name:"Start Legs · strength, knees and hips",exact:true}).click();
  const dialog=p.getByRole("dialog",{name:"Log workout"});
  await expect(dialog.getByLabel("Workout name")).toHaveValue("Legs · strength, knees and hips");
  await expect(dialog).toContainText("3 × 10–15 reps");
  await dialog.locator("fieldset").filter({has:p.locator("input[value='Hip thrusts']")}).getByLabel("Reps").first().fill("15");
  await save(p);
  await expect(plan.locator(".ath-week li").nth(3)).toHaveAttribute("data-done","true");
  await plan.getByRole("button",{name:"Start Legs · strength, knees and hips",exact:true}).click();
  await expect(p.getByRole("dialog")).toContainText("aim 3 full sets");
  await fits(p);
});

test("Log a past workout again with its numbers filled in",async({page:p})=>{
  await button(p,"Workouts").click();
  await button(p,"Log workout").click();
  await p.getByLabel("Workout name").fill("Push day");
  await p.getByLabel("Exercise name").fill("Push-ups");
  await p.getByLabel("Reps").fill("20");
  await save(p);
  const logged=p.locator("article[id^=workout-]");
  await button(p,"Log again").click();
  await expect(p.getByRole("dialog",{name:"Log workout"}).getByLabel("Workout name")).toHaveValue("Push day");
  await expect(p.getByLabel("Exercise name")).toHaveValue("Push-ups");
  await p.getByLabel("Reps").fill("22");
  await save(p);
  await expect(logged).toHaveCount(2);
  await expect(logged.first()).toContainText("22 reps");
  await expect(logged.last()).toContainText("20 reps");
  await button(p,"Log workout").click();
  await expect(p.getByLabel("Exercise name")).toHaveValue("");
  await fits(p);
});
