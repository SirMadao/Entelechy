import {test,expect} from "@playwright/test";

test("Shortcut proposes once and can be undone",async ({page})=>{
  await page.goto("/#/nexus?said=morning%20stretch%20done");
  const panel=page.getByRole("dialog",{name:"Nexus"});
  await expect(panel.getByText("On this device")).toHaveCount(1);
  await expect(page).toHaveURL(/#\/nexus$/);
  await panel.getByText("Confirm",{exact:true}).click();
  await panel.getByText("Undo",{exact:true}).click();
  await expect(panel.getByText("Undone")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
});

test("Nexus layers over a module and drops a proposal",async ({page})=>{
  await page.goto("/#/sanctuary");
  await page.getByRole("button",{name:"Open Nexus"}).click();
  const panel=page.getByRole("dialog",{name:"Nexus"});
  await panel.getByLabel("Ask Nexus").fill("log 3 sets of 15 push-ups");
  await panel.getByText("Send",{exact:true}).click();
  await panel.getByRole("button",{name:/^Drop /}).click();
  await expect(panel.getByText("Confirm",{exact:true})).toHaveCount(0);
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBeTruthy();
  await page.mouse.click(2,2);
  await expect(panel).toBeHidden();
  await expect(page).toHaveURL(/sanctuary$/);
});
