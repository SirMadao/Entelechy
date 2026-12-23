import { expect, test } from "@playwright/test";

/** Guards against the repeated work found in the December 2026 speed review coming back. */
test("Cockpit reads each kind of record once as it opens", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".cockpit")).toBeVisible();
  // Something to read, then a fresh start.
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((done) => { const ask = indexedDB.open("entelechy"); ask.onsuccess = () => done(ask.result); });
    await new Promise((done) => {
      const save = db.transaction("records", "readwrite");
      const at = Date.now() - 3_600_000;
      const base = { deviceId: "01900000-0000-7000-8000-000000000001", createdAt: at };
      const session = "01900000-0000-7000-8000-000000000002";
      save.objectStore("records").put({ ...base, id: "01900000-0000-7000-8000-000000000003", kind: "timer.event", ref: session, body: { type: "start", at } });
      save.objectStore("records").put({ ...base, id: "01900000-0000-7000-8000-000000000004", kind: "timer.event", ref: session, body: { type: "finish", at: at + 1_800_000 } });
      save.oncomplete = done;
    });
    db.close();
  });
  await page.addInitScript(() => {
    const reads: string[] = [];
    Object.assign(window, { reads });
    const read = IDBIndex.prototype.getAll;
    IDBIndex.prototype.getAll = function (query, ...rest) {
      // Newer browsers take the range inside an options object.
      const range = query instanceof IDBKeyRange ? query : (query as { query?: IDBKeyRange } | undefined)?.query;
      if (this.objectStore.name === "records") reads.push(range ? String(range.lower) : "all");
      return read.call(this, query, ...rest);
    };
  });
  await page.reload();
  await expect(page.locator(".cockpit")).toBeVisible();
  await page.waitForTimeout(1500); // the hidden Odyssey, alerts and Nexus's suggestion read too
  const reads = await page.evaluate(() => (window as unknown as { reads: string[] }).reads);
  expect(reads).toEqual(["timer.event"]);
});

test("the other modules are fetched one at a time after opening", async ({ page }) => {
  await page.goto("/");
  const modules = () => page.evaluate(() => performance.getEntriesByType("resource")
    .filter((e) => /\/(Athlete|Observatory|Athena|Skills)-[^/]*\.js/.test(e.name))
    .map((e) => ({ name: /([A-Z]\w+)-[^/]*$/.exec(e.name)![1], from: e.startTime, to: (e as PerformanceResourceTiming).responseEnd })));
  await expect.poll(async () => (await modules()).length, { timeout: 15_000 }).toBe(4);
  const list = await modules();
  expect(list.map((m) => m.name)).toEqual(["Athlete", "Observatory", "Athena", "Skills"]);
  for (let i = 1; i < list.length; i++) expect(list[i]!.from).toBeGreaterThanOrEqual(list[i - 1]!.to);
});

test("the page survives the graphics chip being reset", async ({ page, browser }) => {
  await page.goto("/");
  await expect(page.locator(".cockpit")).toBeVisible();
  const worker = page.waitForEvent("worker");
  const crashed: string[] = [];
  page.on("crash", () => crashed.push("page"));
  await worker; // the Nexus core, prepared while the app is idle
  await page.waitForTimeout(1000);
  const again = page.waitForEvent("worker");
  const control = await browser.newBrowserCDPSession();
  await control.send("Browser.crashGpuProcess").catch(() => undefined); // it answers with an error as it goes
  await again;
  expect(crashed).toEqual([]);
  await expect(page.locator(".cockpit")).toBeVisible();
});
