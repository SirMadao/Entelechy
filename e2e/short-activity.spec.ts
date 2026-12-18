import {expect,test} from "@playwright/test";

test("Short activities retain their length when scheduled",async({page})=>{
  await page.goto("/#/chronos");
  await page.getByRole("button",{name:/New activity/}).click();
  await page.getByLabel("Activity name").fill("Mobility");
  const length=page.getByLabel("Default length in minutes");
  const save=page.getByRole("button",{name:"Save",exact:true});
  await length.fill("0");
  await expect(save).toBeDisabled();
  await expect(page.getByText(/whole number from 1/)).toBeVisible();
  await length.fill("1441");
  await expect(save).toBeDisabled();
  await length.fill("1440");
  await expect(save).toBeEnabled();
  await length.fill("1");
  await expect(save).toBeEnabled();
  await length.fill("3");
  await save.click();
  await expect(page.getByLabel("Minutes",{exact:true})).toHaveValue("3");
  await page.getByLabel("Start",{exact:true}).fill("09:00");
  await page.getByRole("button",{name:"Save block"}).click();
  await expect(page.getByRole("button",{name:"Save changes"})).toBeVisible();
  await page.reload();
  await expect(page.locator('.block[title*="Mobility"][title*="09:00"][title*="09:03"]')).toHaveCount(1);
});
