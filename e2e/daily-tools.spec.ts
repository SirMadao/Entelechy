import {test,expect} from "@playwright/test";

test("Cockpit additions survive a reload",async({page})=>{
  await page.goto("/#/cockpit");
  await page.getByRole("button",{name:"Add quote"}).click();
  const dialog=page.getByRole("dialog");
  await dialog.getByRole("textbox",{name:"Quote"}).fill("Work in small steps.");
  await dialog.getByRole("button",{name:"Save"}).click();
  await page.getByRole("button",{name:"Add practice item"}).click();
  await dialog.getByRole("textbox",{name:"Practice item"}).fill("Rook endings");
  await dialog.getByRole("button",{name:"Save"}).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".transmission blockquote")).toContainText("Work in small steps.");
  await expect(page.getByRole("link",{name:/Rook endings/})).toBeVisible();
});
