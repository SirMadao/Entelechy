import {test,expect} from "@playwright/test";

test("Online recognition never enables background listening",async({page})=>{
  await page.addInitScript(()=>{Object.assign(window,{SpeechRecognition:class {},webkitSpeechRecognition:class {}});});
  await page.route("**/api/nexus/status",r=>r.fulfill({json:{configured:true,source:{provider:"Anthropic"},spentPence:4,capPence:200}}));
  await page.goto("/#/device");
  const settings=page.getByRole("region",{name:"Nexus settings"});
  await expect(settings).toContainText("£0.04 of £2 this month");
  await settings.getByRole("switch",{name:"Hey Nexus"}).click();
  await expect(settings).toContainText("Hey Nexus stays off");
  await expect(settings.getByRole("switch",{name:"Hey Nexus"})).toBeDisabled();
  const layer=settings.getByRole("switch",{name:"Language layer"});
  await expect(layer).toBeChecked();
  await layer.click();
  await expect(layer).not.toBeChecked();
  await page.reload();
  await expect(layer).toBeEnabled();
  await expect(layer).not.toBeChecked();
});

test("Local wake starts again after reload and asks before writing",async({page})=>{
  await page.addInitScript(()=>{
    class Local {
      static async available(){return "available";}
      processLocally=false;
      onresult?: (e:unknown)=>void;
      start(){
        if(this.processLocally) window.addEventListener("say",this.say);
      }
      say=()=>this.onresult?.({resultIndex:0,results:[{0:{transcript:"Hey Nexus morning stretch done"},length:1,isFinal:true}]});
      abort(){window.removeEventListener("say",this.say);}
    }
    Object.assign(window,{SpeechRecognition:Local,webkitSpeechRecognition:Local});
  });
  await page.goto("/#/device");
  const toggle=page.getByRole("switch",{name:"Hey Nexus"});
  await toggle.click();
  await expect(toggle).toBeChecked();
  await page.reload();
  await expect(toggle).toBeChecked();
  await expect(async()=>{
    await page.evaluate(()=>window.dispatchEvent(new Event("say")));
    await expect(page.getByRole("dialog",{name:"Nexus"}).getByText("Confirm",{exact:true})).toBeVisible({timeout:1000});
  }).toPass({timeout:6000});
});
