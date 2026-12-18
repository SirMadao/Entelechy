import {expect,test} from "@playwright/test";

test("Reduce Motion persists across modules and reloads",async({page})=>{
  await page.goto("/#/device");
  const calm=page.getByRole("switch",{name:"Reduce Motion",exact:true});
  await calm.check();
  await page.reload();
  await expect(calm).toBeChecked();
  await page.goto("/#/cockpit");
  await expect(page.locator(".reactor .spin").first()).toHaveCSS("animation-name","none");
});
