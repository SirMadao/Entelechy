/**
 * Does what Dan asks of his plans aloud (D-100, shared/src/nexus/plansTalk.ts):
 * the same writes as Chronos, the to-do lists, Athena and Odyssey make, each
 * taken back by "undo that" for five minutes. Only his own blocks change;
 * Google's own events never do.
 */
import { itemState, standing, weekFor } from "../../../shared/src/academy/plan";
import { dueIn, redoList } from "../../../shared/src/academy/redo";
import { mondayOf, blockTitle, TODO_ACTIVITY, type BlockBody, type BlockView } from "../../../shared/src/chronos";
import { dayKey } from "../../../shared/src/day";
import { newId } from "../../../shared/src/ids";
import { andList, count, dayWords, findBlocks, findTodos, movedTo, pickOne, spokenTime, todoListName, type Deed, type PlanAsk } from "../../../shared/src/nexus";
import { paperName } from "../../../shared/src/academy/papers";
import { loadAcademy } from "../db/academy";
import { EMPTY_ENTRY, remove, saveEntry } from "../db/athena";
import { loadAthlete } from "../db/athlete";
import { createBlock, deleteBlock, editBlock, loadActivities, loadBlocks } from "../db/chronos";
import type { EntelechyDb } from "../db/db";
import { acceptQuest, dropQuest, loadProgressionChoices, progressOf } from "../db/progression";
import { loadPlan } from "../db/revision-plan";
import { loadSessions } from "../db/timer";
import { createTodo, deleteTodo, editTodo, loadTodos } from "../db/todos";
import { canUndo, doDeed } from "./deeds";

export interface PlansDone {
  reply: string;
  end?: boolean;
  offer?: { names: string[]; take: (i: number) => Promise<PlansDone> };
}

const MOST_OFFERED = 4;
const MOST_SAID = 3;
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const sep = (...parts: string[]) => parts.filter(Boolean).join(" ");
const plural = (n: number, one: string) => `${count(n)} ${one}${n === 1 ? "" : "s"}`;
const listed = (xs: string[]) => andList(xs.length > MOST_SAID ? [...xs.slice(0, MOST_SAID), `${count(xs.length - MOST_SAID)} more`] : xs);
const bodyOf = (b: BlockView): BlockBody => ({ activityId: b.activityId, subject: b.subject, start: b.start, end: b.end, ...(b.title && b.todoId ? { title: b.title, todoId: b.todoId } : {}) });

async function progress(db: EntelechyDb, now: number) {
  const [{ sessions }, academy, blocks, choices, athlete, todos] = await Promise.all([
    loadSessions(db), loadAcademy(db), loadBlocks(db), loadProgressionChoices(db), loadAthlete(db), loadTodos(db),
  ]);
  const { papers, attempts, exams } = academy;
  return progressOf({ sessions, papers, attempts, exams, blocks, choices, athlete: athlete.events, todos }, now);
}

/** Does it, or answers it. Null when the words turn out to name nothing of Dan's. */
export async function doPlans(db: EntelechyDb, ask: PlanAsk, now: number): Promise<PlansDone | null> {
  switch (ask.ask) {
    case "block.move":
    case "block.shift":
    case "block.cancel":
    case "block.start": {
      const [all, { all: activities }] = await Promise.all([loadBlocks(db), loadActivities(db)]);
      const name = (b: BlockView) => blockTitle(b, activities).replace(" · ", ", ");
      const found = findBlocks(ask.of, all, activities, now);
      const one = (b: BlockView) => change(db, ask, b, name, all, now);
      if (found.length === 1) return one(found[0]!);
      if (found.length > MOST_OFFERED) return { reply: `There are ${count(found.length)} of those, sir. It's easier to pick it in Chronos.` };
      if (found.length) {
        const names = found.map((b) => `${name(b)} at ${spokenTime(b.start)}`);
        return { reply: `Which one, sir: ${names.join(", or ")}?`, offer: { names, take: (i) => one(found[i]!) } };
      }
      if (ask.ask === "block.move" && ask.todo) {
        const done = await doPlans(db, { ask: "todo.move", title: ask.of.name, to: ask.todo }, now);
        if (done) return done;
      }
      return { reply: ask.of.name ? `I can't find ${ask.of.name} on your plan, sir.` : "There's nothing coming up on your plan, sir." };
    }

    case "rest.shift": {
      const today = dayKey(now);
      const left = (await loadBlocks(db)).filter((b) => !b.deleted && b.start > now && dayKey(b.start) === today);
      if (!left.length) return { reply: "There's nothing left on today's plan, sir." };
      const by = ask.by * 60_000;
      if (left.some((b) => dayKey(b.end + by - 1) !== today)) return { reply: "That would push something past midnight, sir. Move the last one first." };
      if (left.some((b) => b.start + by <= now)) return { reply: "That would put something in the past, sir." };
      const save = (shift: number) => db.transaction("rw", db.records, db.outbox, db.meta, async () => {
        for (const b of left) await editBlock(db, b.id, { ...bodyOf(b), start: b.start + shift, end: b.end + shift });
      });
      await save(by);
      canUndo(now, async () => { await save(0); return "Your day is back as it was, sir."; });
      return { reply: `${capital(plural(left.length, "block"))} moved ${ask.by > 0 ? "back" : "earlier"}, sir. The next starts at ${spokenTime(left[0]!.start + by)}.` };
    }

    case "todo.move":
    case "todo.rename":
    case "todo.remove": {
      const { found } = findTodos(ask.title, await loadTodos(db), now);
      if (!found.length) return ask.ask === "todo.remove" && !ask.sure ? null : ask.ask === "todo.move" ? null : { reply: `I can't find "${ask.title}" on your lists, sir.` };
      const one = async (i: number): Promise<PlansDone> => {
        const t = found[i]!;
        const was = { title: t.title, list: t.list, on: t.on };
        const back = (reply: string) => async () => { await editTodo(db, t.id, was); return reply; };
        if (ask.ask === "todo.move") {
          await editTodo(db, t.id, { ...was, ...ask.to }, now);
          canUndo(now, back(`${t.title} is back where it was, sir.`));
          return { reply: `${t.title} is on ${todoListName(ask.to.list, ask.to.on, now)} now, sir.` };
        }
        if (ask.ask === "todo.rename") {
          await editTodo(db, t.id, { ...was, title: ask.to }, now);
          canUndo(now, back(`It's ${t.title} again, sir.`));
          return { reply: `${ask.to}, sir.` };
        }
        await deleteTodo(db, t.id, now);
        canUndo(now, async () => { await createTodo(db, was); return `${t.title} is back on the list, sir.`; });
        return { reply: `${t.title} is off the list, sir.` };
      };
      if (found.length === 1) return one(0);
      const some = found.slice(0, MOST_OFFERED).map((t) => t.title);
      return { reply: `Which one, sir: ${some.join(", or ")}?`, offer: { names: some, take: one } };
    }

    case "note": {
      const id = await saveEntry(db, { ...EMPTY_ENTRY, text: ask.text });
      canUndo(now, async () => { await remove(db, "entry", id); return "The note is gone, sir."; });
      return { reply: "Noted, sir. It's in Athena." };
    }

    case "level": {
      const { level, worn } = await progress(db, now);
      return { reply: `Level ${level.level}, sir, ${worn.name}. ${Math.max(1, Math.ceil(level.cost - level.into))} XP to the next.` };
    }
    case "quests": {
      const { quests, offers } = await progress(db, now);
      const week = quests.filter((q) => q.week === mondayOf(dayKey(now)));
      const active = week.filter((q) => q.state === "active");
      const won = week.filter((q) => q.state === "complete").length;
      const far = (n: number) => String(Math.floor(n * 10) / 10);
      if (active.length) return { reply: `${active.map((q) => `${q.name}: ${far(Math.min(q.have, q.need))} of ${far(q.need)} ${q.unit}`).join(". ")}.${won ? ` ${capital(plural(won, "quest"))} done already, sir.` : ""}` };
      if (won) return { reply: `${capital(plural(won, "quest"))} done this week, sir, and none under way.` };
      return offers.length ? doPlans(db, { ask: "offers" }, now) : { reply: "No quests this week, sir." };
    }
    case "offers":
    case "quest.accept": {
      const { offers } = await progress(db, now);
      if (!offers.length) return { reply: "There are no more quests to take this week, sir." };
      const names = offers.map((q) => q.name);
      const take = async (i: number): Promise<PlansDone> => {
        const q = offers[i]!;
        const id = await acceptQuest(db, q, now);
        canUndo(now, async () => { await dropQuest(db, id); return `${q.name} is dropped, sir.`; });
        return { reply: `${q.name} accepted, sir. ${q.text}, for ${q.reward} XP.` };
      };
      if (ask.ask === "quest.accept" && ask.name) {
        const i = pickOne(ask.name, names);
        if (i !== null) return take(i);
      }
      const some = offers.slice(0, MOST_SAID);
      return { reply: `On offer, sir: ${some.map((q) => `${q.name}, ${q.text[0]!.toLowerCase()}${q.text.slice(1)}`).join("; ")}. Which would you like?`, offer: { names: names.slice(0, MOST_SAID), take } };
    }

    case "plan": {
      const [plan, log] = await Promise.all([loadPlan(db), loadAcademy(db)]);
      const today = dayKey(now);
      const week = plan.weeks[weekFor(plan, today)];
      if (!week) return { reply: "There's no revision plan loaded, sir. You can add one in Academy." };
      const left = week.items.filter((i) => !itemState(i, week, plan, log, today).done);
      const { due, done, onTrack } = standing(plan, log.ticks, today);
      const track = due ? onTrack ? " You're on track." : ` You're ${plural(due - done, "topic")} behind.` : "";
      const when = week.start > today ? `The plan starts ${dayWords(Date.parse(`${week.start}T12:00:00Z`), now)}` : null;
      if (!left.length) return { reply: `This week's revision is done, sir.${track}` };
      return { reply: `${when ? `${when}, sir, with` : `${capital(count(left.length))} left on this week's plan, sir:`} ${listed(left.map((i) => i.title))}.${track}` };
    }
    case "redo": {
      const { papers, attempts, redos, exams } = await loadAcademy(db);
      const today = dayKey(now);
      const items = redoList(papers, attempts, redos, exams, today);
      const due = items.filter((i) => dueIn(i, today) <= 0);
      if (!items.length) return { reply: "Nothing to redo, sir." };
      if (!due.length) return { reply: `Nothing to redo today, sir. The next is due in ${plural(dueIn(items[0]!, today), "day")}.` };
      return { reply: `${capital(plural(due.length, "question"))} to redo, sir: ${listed(due.map((i) => `question ${i.part} of ${paperName(i.paper).replace(" · ", ", ")}`))}.` };
    }
  }
}

async function change(db: EntelechyDb, ask: Extract<PlanAsk, { of: unknown }>, b: BlockView, name: (b: BlockView) => string, all: readonly BlockView[], now: number): Promise<PlansDone> {
  const title = name(b);
  if (ask.ask === "block.start") {
    // A block under way gets what is left of it.
    const minutes = Math.max(1, Math.round((b.end - Math.max(now, b.start)) / 60_000));
    const activity = (await loadActivities(db)).all.find((a) => a.id === b.activityId && a.id !== TODO_ACTIVITY.id) ?? null;
    const deed: Deed = { ask: "timer.start", activity, subject: b.subject, minutes, pomodoro: false };
    const { reply, end } = (await doDeed(db, deed, now))!;
    return { reply, ...(end ? { end } : {}) };
  }
  if (ask.ask === "block.cancel") {
    await deleteBlock(db, b.id, now);
    canUndo(now, async () => { await createBlock(db, newId(), bodyOf(b)); return `${title} is back on, sir.`; });
    return { reply: `${sep(title, dayWords(b.start, now), `at ${spokenTime(b.start)}`)} is off your plan, sir.` };
  }
  if (b.start <= now) return { reply: `${title} has already started, sir. You can change it in Chronos.` };
  const to = ask.ask === "block.shift" ? { start: b.start + ask.by * 60_000, end: b.end + ask.by * 60_000 } : movedTo(b, ask.day, ask.minute, now);
  if (!to || to.start <= now || dayKey(to.end - 1) !== dayKey(to.start)) return { reply: `That doesn't fit, sir. ${title} would be in the past or run past midnight.` };
  await editBlock(db, b.id, { ...bodyOf(b), ...to }, now);
  canUndo(now, async () => { await editBlock(db, b.id, bodyOf(b)); return `${title} is back at ${spokenTime(b.start)}, sir.`; });
  const clash = all.find((x) => x.id !== b.id && !x.deleted && x.start < to.end && x.end > to.start);
  return { reply: `${sep(title, dayWords(to.start, now), `at ${spokenTime(to.start)}`)}, sir.${clash ? ` That overlaps ${name(clash)}.` : ""}` };
}
