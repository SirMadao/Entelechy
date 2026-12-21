import { expect, test } from "@playwright/test";

test("Nexus holds the module name for a slow first frame",async({page})=>{
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.addInitScript(()=>{
    class Speech {start(){} stop(){} abort(){}}
    Object.assign(window,{SpeechRecognition:Speech,webkitSpeechRecognition:Speech});
    // Control the first-frame notification independently of headless GPU support.
    const NativeWorker=window.Worker;
    class SlowOrb {
      onmessage?: (event:MessageEvent)=>void;
      release=()=>this.onmessage?.(new MessageEvent("message",{data:"painted"}));
      postMessage(data:{surface?:OffscreenCanvas}){
        if(!data.surface)return;
        window.addEventListener("release-core",this.release,{once:true});
        document.documentElement.dataset.core="held";
      }
      terminate(){
        window.removeEventListener("release-core",this.release);
        document.documentElement.dataset.core="stopped";
      }
    }
    window.Worker=new Proxy(NativeWorker,{
      construct(target,args){
        return String(args[0]).includes("bloomRenderer") ? new SlowOrb() : Reflect.construct(target,args);
      }
    });
  });
  await page.goto("/#/cockpit");
  await expect(page.locator(".reactor")).toBeVisible();
  await page.keyboard.press("Control+Alt+n");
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
