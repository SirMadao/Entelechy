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
  /** The microphone takes a moment to open again after Nexus closes. */
  const wake=(words:string)=>expect(async()=>{ await say(words); await expect(nexus).toBeVisible({timeout:500}); }).toPass({timeout:5000});
  const nexus=page.locator(".nx-small");
  await say("Hey Nexus");
  await expect(nexus).toBeVisible();
  await nexus.getByRole("button",{name:"Close Nexus"}).click();
  await expect(nexus).toHaveCount(0);
  await wake("Hey Nexus");
  await expect(nexus).toHaveAttribute("data-phase","Listening");
  await expect(nexus).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(nexus).toHaveCount(0);
  await wake("Yo Nexus");
});
