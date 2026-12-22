import { expect, test, type Page } from "@playwright/test";

const T = Date.parse("2027-01-10T09:00:00Z");
const MIN = 60_000;

/** Records notifications and chimes instead of showing and playing them. */
async function listen(page: Page) {
  await page.addInitScript(() => {
    const heard = { shown: [] as string[], tones: 0 };
    (window as unknown as { heard: typeof heard }).heard = heard;
    Object.defineProperty(Notification, "permission", { get: () => "granted" });
    ServiceWorkerRegistration.prototype.showNotification = async (title, o) => { heard.shown.push(`${title}: ${o?.body}`); };
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) { heard.tones++; start.call(this, when); };
  });
  await page.clock.install({ time: T });
  await page.goto("/#/sanctuary");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.clock.pauseAt(T + MIN);
}
const heard = (page: Page) => page.evaluate(() => (window as unknown as { heard: { shown: string[]; tones: number } }).heard);
const click = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();

/** Moves the clock past a moment, then lets IndexedDB and the ring finish. */
async function expectShown(page: Page, titles: string[]) {
  await expect(async () => {
    await page.clock.runFor(100);
    expect((await heard(page)).shown).toEqual(titles);
  }).toPass({ timeout: 8000 });
}

test("a planned session rings once, on any screen, with pauses left out", async ({ page }) => {
  await listen(page);
  await click(page, "Chess");
  await click(page, "25 min");
  await click(page, "Start");
  await expect(page.getByText("● Live")).toBeVisible();
  await page.clock.runFor(10 * MIN);
  await click(page, "Pause");
  await expect(page.getByText("● Paused")).toBeVisible();
  await page.clock.runFor(30 * MIN);
  expect((await heard(page)).shown).toEqual([]);
  await click(page, "Resume");
  await expect(page.getByText("● Live")).toBeVisible();
  await page.goto("/#/academy");
  await page.clock.runFor(14 * MIN);
  expect((await heard(page)).shown).toEqual([]);
  await page.clock.runFor(MIN);
  await expectShown(page, ["Time’s up: 25 minutes of Chess done. The timer runs on until you finish."]);
  await page.clock.runFor(10 * MIN);
  expect((await heard(page)).shown).toHaveLength(1);
  expect((await heard(page)).tones).toBe(6);
});

test("Pomodoro rings at the end of the round and of the break", async ({ page }) => {
  await listen(page);
  await click(page, "Pomodoro");
  await click(page, "Start");
  await expect(page.getByText("● Live")).toBeVisible();
  await page.clock.runFor(25 * MIN);
  const round = "Round complete: 25 minutes done. Take 5 minutes.";
  await expectShown(page, [round]);
  await expect(async () => {
    await page.clock.runFor(100); // the screen only moves on with the clock
    expect(await page.locator(".dial .mono").innerText()).toBe("Break");
  }).toPass({ timeout: 8000 });
  await page.clock.runFor(5 * MIN);
  await expectShown(page, [round, "Break over: Ready for another round?"]);
});

test("sound and notification can each be turned off", async ({ page }) => {
  await listen(page);
  const group = page.getByRole("group", { name: "When time is up" });
  const sound = group.getByRole("button", { name: "Sound" });
  const notify = group.getByRole("button", { name: "Notification" });
  await expect(sound).toHaveAttribute("aria-pressed", "true");
  await expect(notify).toHaveAttribute("aria-pressed", "true");
  await sound.click();
  await notify.click();
  await click(page, "25 min");
  await click(page, "Start");
  await expect(page.getByText("● Live")).toBeVisible();
  await page.clock.runFor(26 * MIN);
  await expect(page.getByRole("timer")).toHaveText(/^\+00:01/);
  expect(await heard(page)).toEqual({ shown: [], tones: 0 });
  await page.reload();
  await expect(sound).toHaveAttribute("aria-pressed", "false");
  await expect(notify).toHaveAttribute("aria-pressed", "false");
});

test("an empty push shows the words saved on this device", async ({ page, context, baseURL }) => {
  await context.grantPermissions(["notifications"]);
  await page.goto("/#/academy");
  await page.evaluate(() => navigator.serviceWorker.ready);
  const cdp = await context.newCDPSession(page);
  let registrationId = "";
  cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => { registrationId = registrations[0]?.registrationId ?? registrationId; });
  await cdp.send("ServiceWorker.enable");
  await expect.poll(() => registrationId).not.toBe("");
  const push = () => cdp.send("ServiceWorker.deliverPushMessage", { origin: baseURL!, registrationId, data: "" });
  const shown = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => `${n.title}: ${n.body}`).sort());

  await push(); // nothing saved: an iPhone still needs something to show
  await expect.poll(shown).toEqual(["Focus timer: Open Sanctuary to see your session."]);
  await page.evaluate(async () => {
    const at = Date.now();
    const words = [
      { at: at - 1000, title: "Round complete", body: "Rest", tag: "focus-1", silent: false },
      { at: at + 300_000, title: "Break over", body: "Again", tag: "focus-2", silent: false },
    ];
    await (await caches.open("entelechy-alerts")).put("/alerts", Response.json(words));
  });
  await push();
  await expect.poll(shown).toEqual(["Focus timer: Open Sanctuary to see your session.", "Round complete: Rest"]);
});
