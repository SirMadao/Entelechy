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
  const reflection = () => link.evaluate(el => getComputedStyle(el,"::after").animationName);
  await expect.poll(reflection).toBe("control-reflection");
  await page.mouse.move(0,0);
  await expect.poll(async () => (await light())[0]).toBe("0");
  await page.emulateMedia({reducedMotion:"reduce"});
  await link.hover();
  await expect.poll(light).toEqual(["1","none","0s"]);
  await expect.poll(reflection).toBe("none");
});

test("both level meters share a finite shimmer without changing progress", async ({page}) => {
  await page.addInitScript(() => localStorage.setItem("entelechy.motion","system"));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  for (const route of ["cockpit", "odyssey"]) {
    await page.goto("/#/" + route);
    const fill = page.locator(".charge i").first();
    const shine = () => fill.evaluate(el => {
      const style = getComputedStyle(el, "::after");
      return [style.animationName, style.animationDuration, style.animationIterationCount];
    });
    await expect.poll(shine).toEqual(["charge-flow", "1.3s", "14"]);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(shine).toEqual(["none", "0s", "1"]);
    await page.emulateMedia({ reducedMotion: "no-preference" });
  }
});
