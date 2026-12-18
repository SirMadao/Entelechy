import {test,expect} from "@playwright/test";

test("Cockpit additions survive a reload",async({page})=>{
  await page.goto("/#/cockpit");
  const dialog=page.getByRole("dialog");
  await expect(page.locator(".transmission")).toHaveText(/Transmission\s*“The art of becoming\.”\s*$/);
  const controls=page.locator(".practice-actions > :is(a,button)");
  await expect(controls).toHaveCount(2);
  const rects=await controls.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().top));
  expect(rects[0]).toBe(rects[1]);
  await page.getByRole("button",{name:"Add practice item"}).click();
  await dialog.getByRole("textbox",{name:"Practice item"}).fill("Rook endings");
  await dialog.getByRole("button",{name:"Save"}).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("link",{name:/Rook endings/})).toBeVisible();
});
