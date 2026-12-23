import { expect, test } from "@playwright/test";

test("the button glow settles, clears and respects motion preferences", async ({page, isMobile}) => {
  await page.addInitScript(() => localStorage.setItem("entelechy.motion","system"));
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/#/cockpit");
  const link = page.locator(".level .od-open");
  await expect(link).toBeVisible();
  await expect(page.locator(".flight")).toHaveCount(0);
  const light = () => link.evaluate(el => {
    const style = getComputedStyle(el, "::after");
    return [style.opacity, style.transitionProperty, style.transitionDuration];
  });
  if (isMobile) {
    await expect.poll(() => link.evaluate(el => getComputedStyle(el,"::after").content)).toBe("none");
    return;
  }
  await link.hover();
  await expect.poll(light).toEqual(["1", "opacity, transform", "0.16s, 0.16s"]);
  await page.mouse.move(0,0);
  await expect.poll(async () => (await light())[0]).toBe("0");
  await page.emulateMedia({reducedMotion:"reduce"});
  await link.hover();
  await expect.poll(light).toEqual(["1","none","0s"]);
});
