import {test,expect} from "@playwright/test";

// The Windows helper brings Entelechy to the front on "Hey Nexus", then presses Ctrl+Alt+N.
test("Ctrl+Alt+N makes Nexus listen on the screen that is open",async({page})=>{
  await page.addInitScript(()=>{
    class Speech {
      onresult?: (e:unknown)=>void;
      onend?:()=>void;
      start(){ (window as unknown as {listening:number}).listening=((window as unknown as {listening?:number}).listening??0)+1; this.onresult?.({resultIndex:0,results:[{0:{transcript:"morning stretch done"},isFinal:false}]}); }
      abort(){}
      stop(){}
    }
    Object.assign(window,{SpeechRecognition:Speech,webkitSpeechRecognition:Speech});
  });
  await page.goto("/#/sanctuary");
  const panel=page.locator(".nx-small");
  await expect(panel).toHaveCount(0);
  await page.keyboard.press("Control+Alt+KeyN");
  await expect(panel).toBeVisible();
  await expect(panel.locator(".nx-small-open")).toContainText("morning stretch done");
});

test("The Windows helper is served for download",async({request})=>{
  const res=await request.get("/nexus-helper.cmd");
  expect(res.ok()).toBeTruthy();
  const text=await res.text();
  expect(text.startsWith("<# :")).toBeTruthy();
  expect(text).toContain("SetForegroundWindow");
});
