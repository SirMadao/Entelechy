import { test, expect } from "@playwright/test";

test("the module drawer keeps Close in reach on short screens", async ({page}) => {
  await page.setViewportSize({ width: 375, height: 580 });
  await page.goto("/#/athena");
  await page.getByRole("button",{name:"Modules"}).click();
  const menu = page.getByRole("dialog",{name:"Modules"});
  await expect(menu.getByRole("link",{name:"Athena"})).toHaveAttribute("aria-current","page");
  await menu.evaluate(el=>{ el.scrollTop = el.scrollHeight; });
  await expect(menu.getByRole("button",{name:"Close"})).toBeInViewport({ratio:1});
  await menu.getByRole("link",{name:"Device and data"}).click();
  await expect(menu).toBeHidden();
  await expect(page.locator("main")).toHaveAttribute("data-module","device");
});
