import {test,expect} from "@playwright/test";

test("Shortcut proposes once and can be undone",async ({page})=>{
  // After speaking, Nexus listens for a follow-up; a silent stand-in microphone
  // (headless Chromium's own recognition crashes the page).
  await page.addInitScript(()=>{
    class Speech { onend?:()=>void; start(){ (window as unknown as {listening:number}).listening=((window as unknown as {listening?:number}).listening??0)+1; } abort(){ this.onend?.(); } stop(){ this.onend?.(); } }
    Object.assign(window,{SpeechRecognition:Speech,webkitSpeechRecognition:Speech});
  });
  await page.goto("/#/nexus?said=morning%20stretch%20done");
  const panel=page.getByRole("dialog",{name:"Nexus"});
  // The reply is spoken, so only the proposal to confirm is shown, once.
  await expect(panel.getByText("Confirm",{exact:true})).toHaveCount(1);
  await expect(panel.locator(".nx-you")).toHaveCount(0);
  await expect.poll(()=>page.evaluate(()=>(window as unknown as {listening?:number}).listening??0)).toBeGreaterThan(0);
  await expect(page).toHaveURL(/#\/nexus$/);
  await panel.getByText("Confirm",{exact:true}).click();
  await panel.getByText("Undo",{exact:true}).click();
  await expect(panel.getByText("Undone")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
});

test("Nexus layers over a module and drops a proposal",async ({page})=>{
  await page.addInitScript(()=>localStorage.setItem("entelechy.motion","system")); // follow the emulated system setting
  await page.addInitScript(()=>{
    class Speech {
      onresult?: (e:unknown)=>void;
      onend?:()=>void;
      start(){
        const respond=(isFinal:boolean)=>this.onresult?.({resultIndex:0,results:[{0:{transcript:"log 3 sets of 15 push-ups"},isFinal}]});
        respond(false);
        window.addEventListener("finish-command",()=>{respond(true);this.onend?.();},{once:true});
      }
      abort(){}
    }
    Object.assign(window,{SpeechRecognition:Speech,webkitSpeechRecognition:Speech});
  });
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/#/sanctuary");
  const phone=await page.evaluate(()=>/iPhone|iPod/i.test(navigator.userAgent));
  if(phone) await page.getByRole("button",{name:"Open Nexus"}).click();
  else await page.goto("/#/nexus");
  const panel=page.getByRole("dialog",{name:"Nexus"});
  await expect(panel.locator(".nx-heard")).toContainText("15 push-ups");
  await expect(panel.locator("input:not([type=file]), .nx-talk")).toHaveCount(0);
  await expect(panel.locator(".nx-card")).toHaveCount(4);
  await expect(panel.locator(".nx-orb")).toHaveCSS("animation-name","none");
  await page.evaluate(()=>window.dispatchEvent(new Event("finish-command")));
  await panel.getByRole("button",{name:/^Drop /}).click();
  await expect(panel.getByText("Confirm",{exact:true})).toHaveCount(0);
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBeTruthy();
  await page.mouse.click(2,2);
  await expect(panel).toBeHidden();
  await expect(page).toHaveURL(phone?/sanctuary$/:/cockpit$/);
});
