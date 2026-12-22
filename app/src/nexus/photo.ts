/**
 * A photo of a schedule, read into rows for Dan to check (D-067).
 *
 * The photo is redrawn smaller on the device first, which also drops what the
 * camera hides in the file (where and when it was taken). It is sent once to
 * be read and kept nowhere. Only the rows Dan confirms are saved.
 */
import { addDays, londonInstant, type Activity, type BlockView } from "../../../shared/src/chronos";
import { newId } from "../../../shared/src/ids";
import { activityNames, MAX_PHOTO_BYTES, PHOTO_EDGE, scheduleFromTool, type Busy, type SchedulePlan, type ScheduleRow, type TodoRow } from "../../../shared/src/nexus";
import type { Todo } from "../../../shared/src/todos";
import { loadActivities, loadBlocks } from "../db/chronos";
import { loadTodos } from "../db/todos";
import type { EntelechyDb } from "../db/db";
import { write } from "../db/write";
import { listEvents, mirrorGoogle } from "../google";
import { api, base64, languageLayerOn, type NexusSource } from "./nexus";

export interface ScheduleRead {
  rows: ScheduleRow[];
  todoRows: TodoRow[];
  note: string;
  problems: string[];
  source: NexusSource;
  activities: Activity[];
  blocks: BlockView[];
  todos: Todo[];
  /** Google events around the rows, so clashes can be pointed out. Empty when Google cannot be read. */
  events: Busy[];
}

async function shrink(file: Blob): Promise<Blob> {
  const picture = await createImageBitmap(file).catch(() => { throw new Error("I can’t open that picture, sir. A photo or a screenshot works best."); });
  const scale = Math.min(1, PHOTO_EDGE / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const pen = canvas.getContext("2d")!;
  // JPEG has no transparency: a see-through screenshot would otherwise turn black.
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  for (const quality of [0.85, 0.6]) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (blob && blob.size <= MAX_PHOTO_BYTES) return blob;
  }
  throw new Error("That picture is too big for me to send, sir.");
}

/** Dan's own Google events across the rows' days. Chronos's copies are left out: the blocks themselves are compared. */
async function eventsAround(rows: readonly ScheduleRow[]): Promise<Busy[]> {
  const days = rows.map((r) => r.day).filter(Boolean).sort();
  if (!days.length) return [];
  const first = days[0]!;
  const last = days[days.length - 1]! < addDays(first, 40) ? days[days.length - 1]! : addDays(first, 40);
  try {
    const events = await listEvents(londonInstant(first, 0), londonInstant(addDays(last, 2), 0));
    return events.filter((e) => !e.allDay && !e.blockId).map(({ title, start, end }) => ({ title, start, end }));
  } catch {
    return [];
  }
}

/** Sends one photo to be read. Throws with words to show Dan when it cannot be. */
export async function readSchedule(db: EntelechyDb, file: Blob, now = Date.now()): Promise<ScheduleRead> {
  if (!(await languageLayerOn(db))) throw new Error("Reading photos needs the language layer, sir. You can switch it on in Nexus settings.");
  const photoBase64 = await base64(await shrink(file));
  const activities = (await loadActivities(db)).active;
  const r = await api<{ schedule: unknown; source: { provider: string; model: string }; costPence: number; spentPence: number; capPence: number }>(
    "/api/nexus/schedule", { method: "POST", body: JSON.stringify({ photoBase64, activities: activityNames(activities) }) },
  );
  if (!r.ok) {
    throw new Error(r.status === 402 ? "This month’s £2 limit is reached, sir, so I can’t read photos until the 1st."
      : r.status === 0 ? "I can’t reach the server, sir. The photo needs a connection." : `I couldn’t read that photo, sir: ${r.error}.`);
  }
  const read = scheduleFromTool(r.data.schedule, activities, now);
  const [blocks, todos, events] = await Promise.all([loadBlocks(db), loadTodos(db), eventsAround(read.rows)]);
  const { source, costPence, spentPence, capPence } = r.data;
  return { rows: read.rows, todoRows: read.todos, note: read.note, problems: read.problems, activities, blocks, todos, events, source: { where: "sent", ...source, costPence, spentPence, capPence } };
}

export interface ScheduleSaved { activities: string[]; todos: string[]; blocks: string[] }

/** Saves the confirmed plan, all of it or none. */
export async function saveSchedule(db: EntelechyDb, plan: SchedulePlan, now = Date.now()): Promise<ScheduleSaved> {
  const saved: ScheduleSaved = { activities: [], todos: [], blocks: [] };
  let at = now;
  await db.transaction("rw", db.records, db.outbox, db.meta, async () => {
    for (const a of plan.activities) {
      await write(db, "activity.create", a.id, a.body, { now: at++ });
      saved.activities.push(a.id);
    }
    for (const t of plan.todos) {
      await write(db, "todo.create", t.id, t.body, { now: at++ });
      saved.todos.push(t.id);
    }
    for (const b of plan.blocks) {
      const id = newId(at);
      await write(db, "block.create", id, b.body, { now: at++ });
      saved.blocks.push(id);
    }
  });
  return saved;
}

export async function undoSchedule(db: EntelechyDb, saved: ScheduleSaved, now = Date.now()): Promise<void> {
  let at = now;
  await db.transaction("rw", db.records, db.outbox, db.meta, async () => {
    for (const id of saved.blocks) await write(db, "block.delete", id, {}, { now: at++ });
    for (const id of saved.todos) await write(db, "todo.delete", id, {}, { now: at++ });
    for (const id of saved.activities) await write(db, "activity.delete", id, {}, { now: at++ });
  });
}

/** Google takes 20 changes at a time, so a full timetable needs a few goes. Anything left is caught up when Chronos opens. */
export async function sendToGoogle(syncNow: () => Promise<unknown>): Promise<void> {
  try {
    await syncNow();
    for (let i = 0; i < 6; i++) if (!(await mirrorGoogle()).pending) return;
  } catch { /* Offline or Google not connected: Chronos tries again when opened. */ }
}
