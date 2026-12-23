import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { focusByDay } from "../../shared/src/timer";
import { exportAll, restore } from "../src/db/backup";
import { openDb, type EntelechyDb } from "../src/db/db";
import { confirmSession, finishSession, loadSessions, pauseSession, resumeSession, startSession, trimSession } from "../src/db/timer";

const MIN = 60_000;
const T0 = Date.UTC(2027, 0, 10, 9, 0);
let n = 0;
const dbs: EntelechyDb[] = [];
const fresh = () => {
  const db = openDb(`backup-${++n}`);
  dbs.push(db);
  return db;
};
afterEach(async () => {
  for (const db of dbs.splice(0)) await db.delete();
});

async function someHistory(db: EntelechyDb) {
  for (let day = 0; day < 5; day++) {
    const start = T0 + day * 24 * 60 * MIN;
    const id = await startSession(db, { now: start });
    await pauseSession(db, id, start + 20 * MIN);
    await resumeSession(db, id, start + 25 * MIN);
    await finishSession(db, id, start + (day === 4 ? 200 : 60) * MIN);
    if (day === 4) {
      await trimSession(db, id, start + 120 * MIN);
      await confirmSession(db, id);
    }
  }
}

describe("export and restore", () => {
  it("restores an export into an empty install with every count matching", async () => {
    const original = fresh();
    await someHistory(original);
    const file = JSON.parse(JSON.stringify(await exportAll(original))); // as if saved and reopened
    expect(file.counts).toEqual({ "timer.event": 20, "timer.trim": 1, "timer.confirm": 1 });

    const empty = fresh();
    expect(await restore(empty, file)).toEqual({ ok: true, pictures: [], added: 22, alreadyHad: 0, counts: file.counts });
    const before = await loadSessions(original);
    const after = await loadSessions(empty);
    expect(after.sessions.map((s) => s.id)).toEqual(before.sessions.map((s) => s.id));
    expect([...focusByDay(after.sessions)]).toEqual([...focusByDay(before.sessions)]);
    expect((await exportAll(empty)).idsHash).toBe(file.idsHash);
  });

  it("restoring twice, or into the same device, changes nothing", async () => {
    const db = fresh();
    await someHistory(db);
    const file = await exportAll(db);
    expect(await restore(db, file)).toMatchObject({ ok: true, added: 0, alreadyHad: 22 });
    expect(await db.records.count()).toBe(22);
  });

  it("refuses damaged, incomplete or foreign files and changes nothing", async () => {
    const original = fresh();
    await someHistory(original);
    const file = JSON.parse(JSON.stringify(await exportAll(original)));
    const target = fresh();

    expect(await restore(target, { hello: 1 })).toMatchObject({ ok: false, problem: /not an Entelechy export/ });
    expect(await restore(target, { ...file, version: 99 })).toMatchObject({ ok: false });

    const damaged = structuredClone(file);
    damaged.records[3].body.type = "jump";
    expect(await restore(target, damaged)).toMatchObject({ ok: false, problem: /Record 4 is damaged/ });

    const truncated = structuredClone(file);
    truncated.records.pop();
    expect(await restore(target, truncated)).toMatchObject({ ok: false, problem: /incomplete/ });

    expect(await target.records.count()).toBe(0);
  });

  it("queues every restored record for sync, so the server can be refilled from any device's export", async () => {
    const original = fresh();
    await someHistory(original);
    const file = await exportAll(original);
    const other = fresh();
    await restore(other, file);
    expect(await other.outbox.count()).toBe(file.records.length);
    // Restoring onto the device that already has everything queues it all again too.
    await original.outbox.clear();
    await restore(original, file);
    expect(await original.outbox.count()).toBe(file.records.length);
  });
});

describe("pictures in a backup", () => {
  const picture = { id: "0190aaaa-bbbb-7ccc-8ddd-eeeeffff0000", data: "data:image/png;base64,iVBORw0KGgo=" };
  it("travel with the records, and a damaged one refuses the file", async () => {
    const original = fresh();
    await someHistory(original);
    const file = JSON.parse(JSON.stringify(await exportAll(original, T0, [picture])));
    expect(await restore(fresh(), file)).toMatchObject({ ok: true, pictures: [picture] });
    expect(await restore(fresh(), { ...file, pictures: [{ ...picture, data: "data:text/html;base64,AAAA" }] })).toMatchObject({ ok: false });
    expect(await restore(fresh(), { ...file, pictures: undefined })).toMatchObject({ ok: true, pictures: [] });
  });
});
