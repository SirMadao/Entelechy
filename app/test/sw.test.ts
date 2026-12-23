import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Runs the real service worker file with stand-ins for the browser. The
 * headless browser used for whole-flow tests cannot keep notifications.
 */
function serviceWorker(saved: unknown, windows: object[] = []) {
  const handlers: Record<string, (event: unknown) => void> = {};
  const shown: { title: string; body: string; tag: string; silent: boolean }[] = [];
  const opened: string[] = [];
  const self = {
    addEventListener: (type: string, fn: (event: unknown) => void) => { handlers[type] = fn; },
    registration: { showNotification: async (title: string, o: { body: string; tag: string; silent: boolean }) => { shown.push({ title, body: o.body, tag: o.tag, silent: o.silent }); } },
    clients: { matchAll: async () => windows, openWindow: async (url: string) => { opened.push(url); } },
  };
  const caches = { open: async (name: string) => ({ match: async () => (name === "entelechy-alerts" && saved !== undefined ? new Response(saved as string) : undefined) }) };
  new Function("self", "caches", readFileSync(join(import.meta.dirname, "../public/sw.js"), "utf8"))(self, caches);
  const fire = async (type: string, extra: object = {}) => {
    let work: Promise<unknown> = Promise.resolve();
    handlers[type]!({ waitUntil: (p: Promise<unknown>) => { work = p; }, ...extra });
    await work;
  };
  return { fire, shown, opened };
}

const plain = { title: "Focus timer", body: "Open Sanctuary to see your session.", tag: "focus", silent: false };

describe("service worker notifications", () => {
  it("words an empty push from the newest alert that is due", async () => {
    const now = Date.now();
    const { fire, shown } = serviceWorker(JSON.stringify([
      { at: now - 1000, title: "Round complete", body: "Rest", tag: "focus-1", silent: true },
      { at: now + 300_000, title: "Break over", body: "Again", tag: "focus-2", silent: false },
    ]));
    await fire("push");
    expect(shown).toEqual([{ title: "Round complete", body: "Rest", tag: "focus-1", silent: true }]);
  });

  it("always shows something, as iPhones require, even with nothing or nonsense saved", async () => {
    for (const saved of [undefined, "[]", "not json"]) {
      const { fire, shown } = serviceWorker(saved);
      await fire("push");
      expect(shown).toEqual([plain]);
    }
  });

  it("a tap opens Sanctuary, in the app's window if there is one", async () => {
    const notification = { close: () => undefined };
    const closed = serviceWorker(undefined);
    await closed.fire("notificationclick", { notification });
    expect(closed.opened).toEqual(["/#/sanctuary"]);
    const messages: unknown[] = [];
    const open = serviceWorker(undefined, [{ focus: async () => undefined, postMessage: (m: unknown) => messages.push(m) }]);
    await open.fire("notificationclick", { notification });
    expect(open.opened).toEqual([]);
    expect(messages).toEqual([{ type: "open-sanctuary" }]);
  });
});
