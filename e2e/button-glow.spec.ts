import { expect, test } from "@playwright/test";

test("a button turns blue under the mouse, and the glow settles, clears and respects motion preferences", async ({page, isMobile}) => {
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
    return [style.backgroundColor, style.boxShadow, style.outlineStyle, style.borderColor];
  });
  const idle = await appearance();
  const expectBlue = async () => {
    await expect(link).toHaveCSS("background-color", "rgb(33, 67, 97)");
    await expect(link).toHaveCSS("border-color", "rgb(81, 222, 255)");
  };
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
    expect((await link.boundingBox())!.y).toBeCloseTo(box.y - 2);
    expect(await page.evaluate(({x,y}) => document.elementFromPoint(x,y)?.matches(".od-open"),
      {x: box.x + box.width / 2, y: box.y + y})).toBe(true);
    expect(await link.evaluate(el => el.matches(":hover"))).toBe(true);
    await expectBlue();
    await page.mouse.move(0,0);
    await expect(link).toHaveCSS("translate", "none");
    expect(await appearance()).toEqual(idle);
  }
  // The light covers the whole button: it starts before one side and ends past the other.
  await link.hover();
  const ends = await link.evaluate(el => {
    const sweep = el.getAnimations({subtree: true}).find(a => a instanceof CSSAnimation && a.animationName === "control-reflection")!;
    sweep.pause();
    const width = el.clientWidth;
    return [0, 449.9].map(time => {
      sweep.currentTime = time;
      const style = getComputedStyle(el, "::after");
      const light = parseFloat(style.backgroundSize) / 100;
      const left = parseFloat(style.backgroundPositionX) / 100 * (1 - light);
      return [left * width, (left + light) * width, width];
    });
  });
  expect(ends[0][1]).toBeLessThanOrEqual(0);
  expect(ends[1][0]).toBeGreaterThanOrEqual(ends[1][2]);
  await page.mouse.move(0,0);
  await page.emulateMedia({reducedMotion:"reduce"});
  await link.hover();
  await expect.poll(reflection).toBe("none");
  await expect(link).toHaveCSS("translate", "none");
  await expectBlue();
});

test("a module's own button colours give way to the blue, but warnings stay red", async ({page, isMobile}) => {
  test.skip(isMobile, "There is no hover on a phone.");
  await page.goto("/#/sanctuary");
  const tile = page.locator(".subject-chips button").first();
  await tile.hover();
  await expect(tile).toHaveCSS("background-color", "rgb(33, 67, 97)");
  await tile.evaluate(el => el.classList.add("danger"));
  await expect(tile).not.toHaveCSS("background-color", "rgb(33, 67, 97)");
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
