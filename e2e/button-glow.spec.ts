import { expect, test } from "@playwright/test";

test("the button glow settles, clears and respects motion preferences", async ({page, isMobile}) => {
  await page.addInitScript(() => localStorage.setItem("entelechy.motion","system"));
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/#/cockpit");
  const link = page.locator(".level .od-open");
  await expect(link).toBeVisible();
  await expect(page.locator(".flight")).toHaveCount(0);
  if (isMobile) {
    await expect.poll(() => link.evaluate(el => getComputedStyle(el,"::after").content)).toBe("none");
    return;
  }
  const appearance = () => link.evaluate(el => {
    const style = getComputedStyle(el);
    return [getComputedStyle(el, "::after").opacity, style.boxShadow, style.outlineStyle, style.borderColor];
  });
  const idle = await appearance();
  const reflection = () => link.evaluate(el => getComputedStyle(el,"::after").animationName);
  await link.scrollIntoViewIfNeeded();
  const box = (await link.boundingBox())!;
  for (const y of [box.height / 2, box.height - 1]) {
    await link.evaluate(el => {
      el.removeAttribute("data-sweep-ended");
      el.addEventListener("animationend", event => {
        if (event instanceof AnimationEvent && event.animationName === "control-reflection") el.setAttribute("data-sweep-ended", "");
      }, {once: true});
    });
    await page.mouse.move(box.x + box.width / 2, box.y + y);
    await expect.poll(reflection).toBe("control-reflection");
    await expect(link).toHaveAttribute("data-sweep-ended", "");
    await expect(link).toHaveCSS("transform", "none");
    expect(await link.evaluate(el => el.matches(":hover"))).toBe(true);
    expect(await appearance()).toEqual(idle);
    await page.mouse.move(0,0);
  }
  await page.emulateMedia({reducedMotion:"reduce"});
  await link.hover();
  await expect.poll(reflection).toBe("none");
  expect(await appearance()).toEqual(idle);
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
