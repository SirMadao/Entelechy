import { expect, test } from "@playwright/test";

test("Nexus holds the module name for a slow first frame",async({page})=>{
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.addInitScript(()=>{
    class SlowOrb extends Worker {
      override terminate(){
        document.documentElement.dataset.core="stopped";
        super.terminate();
      }
      constructor(url:string|URL,options?:WorkerOptions){
        super(url,options);
        if(!String(url).includes("bloomRenderer"))return;
        this.addEventListener("message",event=>{
          if(event.data!=="painted")return;
          event.stopImmediatePropagation();
          window.addEventListener("release-core",()=>this.onmessage?.(event),{once:true});
          document.documentElement.dataset.core="held";
        });
      }
    }
    window.Worker=SlowOrb;
  });
  await page.goto("/#/nexus");
  const intro=page.locator(".nx-intro");
  await expect(page.locator("html")).toHaveAttribute("data-core","held");
  await page.waitForTimeout(450);
  await expect(intro).toHaveCSS("opacity","1");
  await expect(intro).toHaveText("Nexus");
  await page.evaluate(()=>window.dispatchEvent(new Event("release-core")));
  await expect(intro).toHaveCount(0,{timeout:1100});
  await expect(page.locator(".nx-orb")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("html")).toHaveAttribute("data-core","stopped");
  await expect(page.locator(".frame")).not.toHaveAttribute("data-covered","");
});
