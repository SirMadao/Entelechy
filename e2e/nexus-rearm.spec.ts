import { test, expect } from "@playwright/test";

test("close and wake Nexus again during the previous command window",async ({page})=>{
  await page.addInitScript(()=>{
    class Speech {
      static async available(){return "available";}
      onresult?: (event:unknown)=>void;
      hear=(event:Event)=>this.onresult?.({resultIndex:0,results:[{
        isFinal:true,0:{transcript:(event as CustomEvent<string>).detail}
      }]});
      start(){window.addEventListener("test-speech",this.hear);}
      abort(){window.removeEventListener("test-speech",this.hear);}
      stop(){this.abort();}
    }
    Object.assign(window,{SpeechRecognition:Speech,webkitSpeechRecognition:Speech});
  });
  await page.goto("/#/device");
  const toggle=page.getByRole("switch",{name:"Hey Nexus"});
  await toggle.click();
  await expect(toggle).toBeChecked();
  const say=(detail:string)=>page.evaluate(text=>{
    window.dispatchEvent(new CustomEvent("test-speech",{detail:text}));
  },detail);
  const nexus=page.getByRole("dialog",{name:"Nexus"});
  await say("Hey Nexus");
  await expect(nexus).toBeVisible();
  await nexus.getByRole("button",{name:"Close Nexus"}).click();
  await expect(nexus).toBeHidden();
  await say("Hey Nexus");
  await expect(nexus).toHaveAttribute("data-phase","Listening");
  await expect(nexus).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(nexus).toBeHidden();
  await say("Yo Nexus");
  await expect(nexus).toBeVisible();
});
