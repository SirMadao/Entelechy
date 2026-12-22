import {test,expect} from "@playwright/test";

test("activity colours stay still and the editor fits",async({page})=>{
  for(const route of ["sanctuary","chronos"]){
    await page.goto("/#/"+route);
    await page.getByRole("button",{name:/Add subject or activity|New activity/}).click();
    const editor=page.locator(".editor");
    const last=editor.locator(".activity-swatches button").last();
    await expect(last).toBeVisible();
    await last.hover();
    await last.click();
    await expect(last).toHaveAttribute("aria-pressed","true");
    await expect(last).toHaveCSS("translate","none");
    expect(await editor.evaluate(e=>e.scrollWidth===e.clientWidth && e.scrollHeight===e.clientHeight)).toBe(true);
    await editor.getByText("Cancel").click();
  }
});

test("Academy and Odyssey stack the shorter column independently",async({page})=>{
  for(const [route,first,second] of [["academy","#sum-title","#topics-title"],["odyssey","text=Hall of fame","text=Exam bosses"]] as const){
    await page.goto("/#/"+route);
    const panel=(selector:string)=>page.locator(selector).first().locator("xpath=ancestor::section[1]");
    await expect(panel(second)).toBeVisible();
    if(page.viewportSize()!.width>1100){
      await page.evaluate(()=>document.getAnimations().forEach(a=>{if((a as CSSAnimation).animationName==="machine-panel")a.finish();})); // measure the panels at rest
      const a=(await panel(first).boundingBox())!,b=(await panel(second).boundingBox())!;
      expect(b.y-a.y-a.height).toBeLessThan(32);
    }
    if(route==="odyssey")await expect(panel(second).getByText("Open Academy →")).toHaveClass(/od-action/);
  }
});

test("Athlete scores stay steady and both instruments sweep smoothly",async({page})=>{
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/#/athlete");
  for(const name of ["Football","Athletics"]){
    await page.getByRole("button",{name,exact:true}).click();
    const headings=page.locator(".ath .panel h2");
    await expect(headings.filter({hasText:"Personal records"})).toBeVisible();
    await expect(headings.filter({hasText:"Last 90 days"})).toBeVisible();
    for(const heading of await headings.all())await expect(heading).toHaveCSS("animation-name","none");
  }
  for(const route of ["cockpit","sanctuary"]){
    await page.goto("/#/"+route);
    const sweep=page.locator(".hud-second");
    await expect(sweep).toHaveCSS("animation-timing-function","linear");
    await expect(sweep.locator("path")).toHaveCount(3);
  }
});

test("Nexus keeps replies vertically scrollable without sideways scrollbars",async({page})=>{
  await page.goto("/#/nexus?said=morning%20stretch%20done");
  await expect(page.locator(".nx-turn")).toBeVisible();
  for(const selector of [".nx",".nx-inner",".nx-log"]){
    await expect(page.locator(selector)).toHaveCSS("overflow-x","hidden");
    await expect(page.locator(selector)).toHaveCSS("overflow-y","auto");
  }
});
