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
    await page.evaluate(()=>{location.hash="/nexus";});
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
