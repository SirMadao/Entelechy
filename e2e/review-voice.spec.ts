import { expect, test } from "@playwright/test";

test("Sunday review waits for consent at 20:00 London time",async ({page})=>{
  // British Summer Time, an hour ahead of UTC.
  await page.clock.install({time:new Date("2026-07-05T18:59:00Z")});
  await page.addInitScript(()=>{
    Object.defineProperty(window,"speechSynthesis",{value:{
      getVoices:()=>[],
      addEventListener(){},removeEventListener(){},
      cancel(){},
      speak(u:SpeechSynthesisUtterance){if(document.querySelector("dialog.nx[open]"))document.body.dataset.read=u.text;}
    }});
  });
  await page.goto("/#/cockpit");
  const replay=page.getByRole("button",{name:"Read weekly review aloud"});
  await expect(replay).toBeVisible();
  const offer=page.getByRole("complementary",{name:"Nexus weekly review"});
  await expect(offer).toHaveCount(0);
  await page.clock.fastForward(61000);
  await expect(offer).toBeVisible();
  await expect(page.locator("body")).not.toHaveAttribute("data-read",/.+/);
  await offer.getByText("Not now").click();
  await page.reload();
  await expect(replay).toBeVisible();
  await expect(offer).toHaveCount(0);
  await replay.click();
  await expect(page.locator("body")).toHaveAttribute("data-read",/.+/);
  const nexus=page.getByRole("dialog",{name:"Nexus"});
  await expect(nexus).toHaveAttribute("data-phase","Speaking");
  await nexus.getByText("Stop reading").click();
  await expect(nexus).toBeHidden();
  await expect(offer).toHaveCount(0);
});
