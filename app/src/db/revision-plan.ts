/** Revision plan storage (D-095): the plan loads from a file, and its topics use Academy's own ticks. */
import { foldPlan, parsePlanFile, type ItemState, type PlanItem, type RevisionPlan } from "../../../shared/src/academy/plan";
import type { Tick } from "../../../shared/src/academy/revision";
import { newId } from "../../../shared/src/ids";
import { tickTopic, untick } from "./academy";
import { folded, type EntelechyDb } from "./db";
import { write } from "./write";

export const loadPlan: (db: EntelechyDb) => Promise<RevisionPlan> = folded(["plan.week", "plan.done"], foldPlan);

/** Loads a plan file in place of the plan before it. Ticks stay, because items keep their IDs. */
export async function importPlan(db: EntelechyDb, text: string, fileName?: string, now = Date.now()): Promise<number> {
  const weeks = parsePlanFile(text, fileName);
  await db.transaction("rw", db.records, db.outbox, db.meta, async () => {
    const gone = (await loadPlan(db)).weeks.filter((w) => !weeks.some((n) => n.start === w.start));
    for (const w of [...weeks, ...gone.map((g) => ({ start: g.start, title: g.title, items: [] }))]) await write(db, "plan.week", newId(now), w, { now });
  });
  return weeks.length;
}

/** Ticks an item, or takes today's tick back. Topics are ticked in Academy, so they count everywhere. */
export async function toggleItem(db: EntelechyDb, item: PlanItem, state: ItemState, ticks: readonly Tick[], today: string): Promise<void> {
  if (!item.topics) return void await write(db, "plan.done", newId(), { item: item.id, done: !state.done });
  await db.transaction("rw", db.records, db.outbox, db.meta, async () => {
    if (!state.done) for (const t of state.left) await tickTopic(db, item.subject!, t, today);
    else for (const t of ticks) if (t.subject === item.subject && t.on === today && state.today.includes(t.topic)) await untick(db, t.id);
  });
}
