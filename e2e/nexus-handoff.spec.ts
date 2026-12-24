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
      postMessage(data:{surface?:OffscreenCanvas;calm?:boolean}){
        if(!data.surface){ document.documentElement.dataset.drawing=String(!data.calm); return; }
        window.addEventListener("release-core",this.release,{once:true});
        document.documentElement.dataset.core="held";
      }
      terminate(){
        window.removeEventListener("release-core",this.release);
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
  await page.evaluate(()=>{location.hash="/nexus";});
  const intro=page.locator(".nx-intro");
  await expect(page.locator("html")).toHaveAttribute("data-core","held");
  await page.waitForTimeout(450);
  await expect(intro).toHaveCSS("opacity","1");
  await expect(intro).toHaveText("Nexus");
  await page.evaluate(()=>window.dispatchEvent(new Event("release-core")));
  await expect(intro).toHaveCount(0,{timeout:1100});
  await expect(page.locator(".nx-orb")).toBeVisible();
  await page.keyboard.press("Escape");
  // The renderer is kept for next time, but draws nothing while Nexus is closed.
  await expect(page.locator("html")).toHaveAttribute("data-drawing","false");
  await expect(page.locator(".frame")).not.toHaveAttribute("data-covered","");
});

test("Once prepared, Nexus opens straight onto its core, with no title to wait for",async({page})=>{
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.addInitScript(()=>{
    class Speech {start(){} stop(){} abort(){}}
    Object.assign(window,{SpeechRecognition:Speech,webkitSpeechRecognition:Speech,made:0,titles:0});
    const NativeWorker=window.Worker;
    window.Worker=new Proxy(NativeWorker,{construct(target,args){
      if(String(args[0]).includes("bloomRenderer"))(window as unknown as {made:number}).made++;
      const worker=Reflect.construct(target,args) as Worker;
      worker.addEventListener("message",e=>{if(e.data==="painted")document.documentElement.dataset.core="painted";});
      return worker;
    }});
    new MutationObserver(()=>{if(document.querySelector(".nx-intro,.nx-blackout"))(window as unknown as {titles:number}).titles++;})
      .observe(document,{subtree:true,childList:true});
  });
  await page.goto("/#/cockpit");
  await expect(page.locator("html")).toHaveAttribute("data-core","painted",{timeout:15_000});
  const panel=page.getByRole("dialog",{name:"Nexus"});
  for(let pass=0;pass<2;pass++){
    await page.evaluate(()=>{location.hash="/nexus";});
    await expect(panel.locator(".nx-orb canvas")).toHaveCount(2);
    await expect(panel.locator(".nx-hud")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  }
  expect(await page.evaluate(()=>[(window as unknown as {made:number}).made,(window as unknown as {titles:number}).titles])).toEqual([1,0]);
});

test("background orb preparation yields to module transitions", async ({page})=>{
  await page.addInitScript(()=>{
    const root = document.documentElement;
    // Record the state at construction even if the worker finishes much later.
    window.Worker = new Proxy(window.Worker, { construct(target,args) {
      if (String(args[0]).includes("bloomRenderer")) {
        document.documentElement.dataset.orbStart = document.documentElement.dataset.arriving ? "busy" : "clear";
      }
      return Reflect.construct(target,args);
    }});
    if (root) root.dataset.arriving = "true";
    else document.addEventListener("DOMContentLoaded",()=>document.documentElement.dataset.arriving = "true");
  });
  await page.goto("/#/cockpit");
  await expect(page.locator(".cockpit")).toBeVisible();
  await page.waitForTimeout(1900);
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-arriving","true");
  expect(await html.getAttribute("data-orb-start")).toBeNull();
  await page.evaluate(()=>{delete document.documentElement.dataset.arriving;});
  await expect(html).toHaveAttribute("data-orb-start","clear",{timeout:10000});
});
