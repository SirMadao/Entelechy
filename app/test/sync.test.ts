import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { focusByDay } from "../../shared/src/timer";
import { handleApi, type Env } from "../../worker/src/index";
import { makeD1 } from "../../worker/test/d1-shim";
import { openDb, type EntelechyDb } from "../src/db/db";
import { finishSession, loadSessions, startSession } from "../src/db/timer";
import { pending } from "../src/db/write";
import { NotPairedError, pairDevice, syncOnce, type Fetch } from "../src/sync/client";
import { SyncScheduler } from "../src/sync/scheduler";

const ORIGIN = "https://entelechy.example";
const PASS = "pass phrase for tests";
const MIN = 60_000;
const T0 = Date.UTC(2027, 0, 10, 9, 0);

let n = 0;
const dbs: EntelechyDb[] = [];
afterEach(async () => {
  for (const db of dbs.splice(0)) await db.delete();
});

/** A device: its own database and a fetch that keeps its cookie, talking to one shared server. */
function device(env: Env) {
  const db = openDb(`sync-${++n}`);
  dbs.push(db);
  let cookie = "";
  let online = true;
  const fetcher: Fetch = async (path, init = {}) => {
    if (!online) throw new TypeError("Failed to fetch");
    const headers = new Headers(init.headers);
    headers.set("origin", ORIGIN);
    if (cookie) headers.set("cookie", cookie);
    const res = await handleApi(new Request(ORIGIN + path, { ...init, headers }), env);
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0]!;
    return res;
  };
  return { db, fetcher, setOnline: (v: boolean) => (online = v) };
}

const server = () => ({ DB: makeD1(), PAIRING_PASSPHRASE: PASS, ASSETS: {} } as unknown as Env);

describe("two devices syncing through the server", () => {
  it("refuses to sync before pairing", async () => {
    const d = device(server());
    await expect(syncOnce(d.db, d.fetcher)).rejects.toBeInstanceOf(NotPairedError);
  });

  it("brings an offline phone's session to the PC, with nothing lost or doubled", async () => {
    const env = server();
    const pc = device(env);
    const phone = device(env);
    await pairDevice(pc.db, pc.fetcher, "PC", PASS);
    await pairDevice(phone.db, phone.fetcher, "iPhone", PASS);

    // At the library, offline.
    phone.setOnline(false);
    const s = await startSession(phone.db, { now: T0 });
    await finishSession(phone.db, s, T0 + 90 * MIN);
    await expect(syncOnce(phone.db, phone.fetcher)).rejects.toThrow();
    expect(await pending(phone.db)).toHaveLength(2);

    // Back online: sync twice (as if the first reply was lost), then the PC syncs.
    phone.setOnline(true);
    expect(await syncOnce(phone.db, phone.fetcher)).toEqual({ sent: 2, received: 0, rejected: 0 });
    expect(await syncOnce(phone.db, phone.fetcher)).toEqual({ sent: 0, received: 0, rejected: 0 });
    expect(await syncOnce(pc.db, pc.fetcher)).toEqual({ sent: 0, received: 2, rejected: 0 });

    const { sessions } = await loadSessions(pc.db);
    expect([...focusByDay(sessions)]).toEqual([["2027-01-10", 90 * MIN]]);
  });

  it("counts overlapping sessions from both devices once", async () => {
    const env = server();
    const pc = device(env);
    const phone = device(env);
    await pairDevice(pc.db, pc.fetcher, "PC", PASS);
    await pairDevice(phone.db, phone.fetcher, "iPhone", PASS);

    const a = await startSession(pc.db, { now: T0 });
    await finishSession(pc.db, a, T0 + 60 * MIN);
    const b = await startSession(phone.db, { now: T0 + 30 * MIN });
    await finishSession(phone.db, b, T0 + 90 * MIN);
    await syncOnce(pc.db, pc.fetcher);
    await syncOnce(phone.db, phone.fetcher);
    await syncOnce(pc.db, pc.fetcher);

    for (const d of [pc, phone]) {
      const { sessions } = await loadSessions(d.db);
      expect(sessions).toHaveLength(2);
      expect([...focusByDay(sessions)]).toEqual([["2027-01-10", 90 * MIN]]);
    }
  });
});

describe("sync scheduler", () => {
  it("a sync asked for mid-sync waits for a run that includes the new change", async () => {
    const env = server();
    const pc = device(env);
    await pairDevice(pc.db, pc.fetcher, "PC", PASS);
    // Hold the first run's push open, so the change below lands while it is under way.
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let held = false;
    let reached!: () => void;
    const inPush = new Promise<void>((r) => (reached = r));
    const sync = new SyncScheduler(pc.db, async (path, init) => {
      if (!held && path.startsWith("/api/sync/push")) { held = true; reached(); await gate; }
      return pc.fetcher(path, init);
    });
    const s0 = await startSession(pc.db, { now: T0 - 60 * MIN });
    await finishSession(pc.db, s0, T0 - 30 * MIN);
    const first = sync.now();
    await inPush;
    const s = await startSession(pc.db, { now: T0 });
    await finishSession(pc.db, s, T0 + 30 * MIN);
    const second = sync.now();
    release();
    await second;
    expect(await pending(pc.db)).toHaveLength(0);
    await first;
  });
});
