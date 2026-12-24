import { expect, test } from "@playwright/test";

test("Nexus releases the underlying instruments and keeps the scroll position",async ({page})=>{
  await page.addInitScript(()=>{
    class Speech {start(){} stop(){} abort(){}}
    Object.assign(window,{SpeechRecognition:Speech,webkitSpeechRecognition:Speech});
  });
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/#/cockpit");
  const frame=page.locator(".frame");
  await expect(page.locator(".reactor")).toBeVisible();
  await expect(page.locator(".flight")).toHaveCount(0);
  const panel=page.getByRole("dialog",{name:"Nexus"});
  await page.evaluate(()=>window.scrollTo(0,100));
  const top=await page.evaluate(()=>scrollY);
  for(let pass=0;pass<2;pass++){
    await page.keyboard.press("Control+Alt+n");
    await expect(panel).toBeVisible();
    await expect(panel.locator(".nx-orb")).toBeVisible();
    await expect(frame).toHaveAttribute("data-covered","");
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(frame).not.toHaveAttribute("data-covered","");
    await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(top);
    await expect.poll(()=>page.locator(".reactor .spin").first().evaluate(el=>
      el.getAnimations().some(animation=>animation.playState==="running")
    )).toBe(true);
  }
});

test("Nexus fades in over the page and out again, and can be reopened while it fades",async ({page})=>{
  await page.addInitScript(()=>{
    class Speech {start(){} stop(){} abort(){}}
    Object.assign(window,{SpeechRecognition:Speech,webkitSpeechRecognition:Speech});
  });
  await page.goto("/#/cockpit");
  await expect(page.locator(".reactor")).toBeVisible();
  const panel=page.getByRole("dialog",{name:"Nexus"}), frame=page.locator(".frame");
  await page.waitForTimeout(500);
  // The page is still there under Nexus when it first shows.
  const under=await page.evaluate(()=>new Promise(done=>{
    const nexus=document.querySelector("dialog.nx")!;
    new MutationObserver((_,o)=>{o.disconnect();done(document.querySelector(".frame")!.hasAttribute("data-covered"));}).observe(nexus,{attributeFilter:["open"]});
    dispatchEvent(new KeyboardEvent("keydown",{code:"KeyN",ctrlKey:true,altKey:true}));
  }));
  expect(under).toBe(false);
  await expect(frame).toHaveAttribute("data-covered","");
  await page.evaluate(()=>{
    document.querySelector<HTMLElement>(".nx-close")!.click();
    if(!document.querySelector("dialog.nx[open][data-leaving]"))throw new Error("closed without a fade");
    dispatchEvent(new KeyboardEvent("keydown",{code:"KeyN",ctrlKey:true,altKey:true}));
  });
  await expect(frame).toHaveAttribute("data-covered","");
  await expect(panel).toBeVisible();
  await expect(panel).not.toHaveAttribute("data-leaving","");
  await panel.getByRole("button",{name:"Close Nexus"}).click();
  await expect(panel).toBeHidden();
  await expect(frame).not.toHaveAttribute("data-covered","");
});
