import { british } from "./format";
import "./Readability.css";
import "./Draft.css";
/**
 * Chronos, built to ChatGPT's Chronos redesign (Entelechy-v1-Chronos, 16
 * December 2026): day navigation with a date picker, an activities panel with
 * new / edit / delete, a full-day view that scrolls, Google events told apart
 * from Entelechy blocks and the draft, and deletes that can be undone.
 *
 * With Google connected (D-052) any event can be moved or deleted, and blocks
 * reach the "Entelechy" calendar through the Worker (D-052): saving, moving or
 * deleting a block syncs it, and the Worker adds, moves or deletes the real
 * event. Blocks made offline or on another device follow on their next sync.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ACTIVITIES, activity, ACTIVITY_KINDS, addDays, BLOCK_SUBJECTS, blocksOnDay, blockTitle, londonInstant, subjectNamed,
  MAX_ACTIVITY_NAME, minuteOfDay, showClock, TODO_ACTIVITY, type Activity, type ActivityBody, type ActivityKind, type ActivityList, type BlockBody, type BlockView,
} from "../../../shared/src/chronos";
import { dayKey } from "../../../shared/src/day";
import { newId } from "../../../shared/src/ids";
import { readChronosLink, type Idea } from "../../../shared/src/ideas";
import { createActivity, createBlock, createBlocks, deleteActivity, deleteBlock, deleteBlocks, editActivity, editBlock, loadActivities, loadBlocks } from "../db/chronos";
import { getMeta, setMeta } from "../db/write";
import {
  CONNECT_RESULT, connectGoogle, deleteEvent, disconnectGoogle, googleStatus, listEvents, mirrorGoogle, updateEvent, type CalEvent, type GoogleStatus,
} from "../google";
import { db, onNewRecords, sync, useNow } from "../state";
import { deleteTodo, loadTodos } from "../db/todos";
import { TODO_BLOCK_MIN, type Todo, type TodoList } from "../../../shared/src/todos";
import { Icon } from "./Icon";
import { listName, TODO_DRAG, TodoLists } from "./Todos";
import { dowOf, planDay, type Slot } from "../../../shared/src/week-template";
import { WeekTemplate } from "./WeekTemplate";
import { SkillPlan } from "./SkillPlan";
import "./ChronosIdeas.css";

const SUBJECT_KEY = "chronos.subject";
const TAB_KEY = "chronos.tab";
type Tab = "activities" | TodoList;
const UNDO_MS = 7000;
/** The Worker sends 20 changes to Google a pass; a whole week of routine blocks needs a few. */
const MIRROR_PASSES = 6;
/** Google changes on its own, so an open day is read again this often, and on coming back to the app. */
const GOOGLE_EVERY_MS = 5 * 60_000;
const GOOGLE_TONE = "#abbcff";
const needsSubject = (a: Activity) => !a.subject && (a.kind === "revision" || a.kind === "paper");
const KIND_TEXT: Record<ActivityKind, string> = { revision: "Revision (asks for a subject)", paper: "Past paper (asks for a subject)", practice: "Practice", other: "Other" };

const dayTitle = (day: string, short: boolean) =>
  british(new Date(`${day}T12:00:00Z`), { weekday: short ? "short" : "long", day: "numeric", month: short ? "short" : "long", year: "numeric", timeZone: "UTC" });
const wholeDays = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
const clockToMin = (s: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** Something on the day view. Minutes are London minutes from this day's midnight. */
interface Item {
  key: string;
  type: "block" | "google" | "draft";
  name: string;
  tone: string;
  from: number;
  to: number;
  block?: BlockView;
  event?: CalEvent;
}
type Selection = { type: "draft" } | { type: "block"; id: string } | { type: "google"; key: string } | null;
interface Draft { activityId: string; start: number; min: number; todo?: { id: string; title: string }; idea?: Idea }
interface Pending { message: string; run: () => Promise<void>; undo: () => void }

/** Side-by-side lanes for items that overlap, as in the design. */
function lanes(items: Item[]): Map<string, { lane: number; of: number }> {
  const out = new Map<string, { lane: number; of: number }>();
  const sorted = [...items].sort((a, b) => a.from - b.from || a.to - b.to);
  let group: Item[] = [];
  let end = -1;
  const close = () => {
    const width = Math.max(0, ...group.map((g) => out.get(g.key)!.lane)) + 1;
    for (const g of group) out.get(g.key)!.of = width;
  };
  for (const it of sorted) {
    if (it.from >= end && group.length) { close(); group = []; }
    end = Math.max(end, it.to);
    let lane = 0;
    while (group.some((g) => out.get(g.key)!.lane === lane && g.to > it.from)) lane++;
    out.set(it.key, { lane, of: 1 });
    group.push(it);
  }
  if (group.length) close();
  return out;
}

const MIN_ACTIVITY_MINUTES = 1;

export function Chronos() {
  const now = useNow(30_000);
  const today = dayKey(now);
  const [arrived] = useState(() => readChronosLink(location.hash));
  const [ideas, setIdeas] = useState<Idea[]>(arrived.ideas);
  const [day, setDay] = useState(arrived.day ?? arrived.ideas[0]?.day ?? today);
  const [blocks, setBlocks] = useState<BlockView[]>([]);
  const [acts, setActs] = useState<ActivityList>({ active: [...ACTIVITIES], all: [...ACTIVITIES] });
  const [todos, setTodos] = useState<Todo[]>([]);
  const [tab, setTab] = useState<Tab>("activities");
  /** A link chose the list, so the one last used is not put back over it. */
  const linked = useRef(false);
  const [toolId, setToolId] = useState<string>(ACTIVITIES[0]!.id);
  const [subject, setSubject] = useState<string>(BLOCK_SUBJECTS[0]);
  const [draft, setDraft] = useState<Draft | null>(null);
  /** A new subject chosen for a saved block, not saved yet. */
  const [resubject, setResubject] = useState<{ id: string; to: string } | null>(null);
  const [selection, setSelection] = useState<Selection>(null);
  const [whenText, setWhenText] = useState("");
  const [minsText, setMinsText] = useState("");
  const [editor, setEditor] = useState<{ id: string | null } | null>(null);
  const [toast, setToast] = useState<{ message: string; undo?: () => void; untilDone?: boolean } | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [google, setGoogle] = useState<GoogleStatus | null>(null);
  // Kept with the day they are for, so one day's events never show on another.
  const [fromGoogle, setFromGoogle] = useState<{ day: string; events: CalEvent[] } | null>(null);
  const gEvents = useMemo(() => (fromGoogle?.day === day ? fromGoogle.events : []), [fromGoogle, day]);
  const [gError, setGError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [phone, setPhone] = useState(() => matchMedia("(max-width: 930px)").matches);
  const [typedStart, setTypedStart] = useState<number | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const axis = useRef<HTMLDivElement>(null);
  const pending = useRef<{ p: Pending; timer: number } | null>(null);
  const connected = !!google?.connected;

  useEffect(() => {
    const mq = matchMedia("(max-width: 930px)");
    const on = () => setPhone(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const refresh = useCallback(async () => {
    setBlocks(await loadBlocks(db));
    setActs(await loadActivities(db));
    setTodos(await loadTodos(db));
  }, []);
  useEffect(() => {
    void refresh();
    void getMeta<string>(db, SUBJECT_KEY).then((s) => s && setSubject(s));
    void getMeta<Tab>(db, TAB_KEY).then((t) => { if (t && !linked.current) setTab(t); });
  }, [refresh]);
  useEffect(() => onNewRecords(() => void refresh()), [refresh]);

  /* ---------- notices and undo ---------- */

  const notify = (message: string) => setToast({ message });
  const fail = (err: unknown) => notify(err instanceof Error ? err.message : String(err));
  const flush = useCallback(async () => {
    const cur = pending.current;
    if (!cur) return;
    pending.current = null;
    clearTimeout(cur.timer);
    try { await cur.p.run(); } catch (err) { cur.p.undo(); setToast({ message: err instanceof Error ? err.message : String(err) }); }
  }, []);
  /** Hides something at once and really deletes it only when Undo is no longer offered. */
  const later = (p: Pending) => {
    void flush();
    const timer = window.setTimeout(() => { void flush().then(() => setToast((t) => (t?.message === p.message ? null : t))); }, UNDO_MS);
    pending.current = { p, timer };
    setToast({
      message: p.message,
      untilDone: true,
      undo: () => {
        if (pending.current?.p !== p) return;
        clearTimeout(pending.current.timer);
        pending.current = null;
        p.undo();
        setToast(null);
      },
    });
  };
  useEffect(() => () => { void flush(); }, [flush]);
  // Leaving the app finishes a waiting delete: a phone may close it before Undo runs out.
  useEffect(() => {
    const left = () => { if (document.hidden && pending.current) { void flush(); setToast(null); } };
    document.addEventListener("visibilitychange", left);
    return () => document.removeEventListener("visibilitychange", left);
  }, [flush]);
  // Every notice goes after a few seconds, including "Draft deleted · Undo" (Dan saw it stay forever).
  // A waiting delete's notice is cleared by `later` once the delete is saved, so it never goes first.
  useEffect(() => {
    if (!toast || toast.untilDone) return;
    const t = window.setTimeout(() => setToast(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [toast]);
  const hide = (key: string) => setHidden((h) => new Set(h).add(key));
  const unhide = (key: string) => setHidden((h) => { const n = new Set(h); n.delete(key); return n; });

  /* ---------- Google ---------- */

  useEffect(() => {
    const result = /[?&]google=([a-z-]+)/.exec(location.hash)?.[1];
    if (result) {
      if (CONNECT_RESULT[result]) notify(CONNECT_RESULT[result]!);
      history.replaceState(null, "", "#/chronos");
    }
    // Ideas and the day are taken once, so coming back later starts on today.
    if (arrived.day || arrived.ideas.length) history.replaceState(null, "", "#/chronos");
    googleStatus().then(setGoogle, () => setGoogle(null));
  }, [arrived]);
  const shownDay = useRef(day);
  shownDay.current = day;
  const asked = useRef(0);
  const loadGoogle = useCallback(async () => {
    const ask = ++asked.current;
    if (!connected) { setFromGoogle(null); setGError(null); return; }
    const d = shownDay.current;
    try {
      const events = await listEvents(londonInstant(d, 0), londonInstant(addDays(d, 1), 0));
      // A slow answer must not replace a newer one, such as the next day's.
      if (ask !== asked.current) return;
      setFromGoogle({ day: d, events });
      setGError(null);
    } catch (err) {
      if (ask !== asked.current) return;
      // Kept on screen (not a passing notice) so a Google problem is never silent.
      setGError(err instanceof Error ? err.message : String(err));
      googleStatus().then(setGoogle, () => undefined);
    }
  }, [connected]);
  useEffect(() => { void loadGoogle(); }, [loadGoogle, day]);
  useEffect(() => {
    if (!connected) return;
    let last = Date.now();
    const again = () => {
      if (document.hidden || Date.now() - last < GOOGLE_EVERY_MS) return;
      last = Date.now();
      void loadGoogle();
    };
    const timer = setInterval(again, GOOGLE_EVERY_MS);
    document.addEventListener("visibilitychange", again);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", again); };
  }, [connected, loadGoogle]);

  /** Syncs block changes, then has the Worker bring Google Calendar in line. */
  const toGoogle = useCallback(async (): Promise<string | null> => {
    await sync.now();
    try {
      let r = await mirrorGoogle();
      for (let i = 1; i < MIRROR_PASSES && r.pending > 0 && !r.failed?.length; i++) r = await mirrorGoogle();
      await loadGoogle();
      // The other blocks went through; say which ones Google refused (review 006, S3).
      const failed = r.failed ?? [];
      if (failed.length) return `Google refused ${failed.length === 1 ? "1 block" : `${failed.length} blocks`}: ${failed[0]!.problem}`;
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
  }, [loadGoogle]);
  // On opening Chronos, catch up on blocks made offline or on another device.
  useEffect(() => { if (connected) void toGoogle().then((problem) => { if (problem) setGError(current => current ?? problem); }); }, [connected, toGoogle]);

  /* ---------- what is on the day ---------- */

  const dayStart = londonInstant(day, 0);
  const dayEnd = londonInstant(addDays(day, 1), 0);
  // London clock minutes, not minutes since midnight: on the two clock-change days those differ by an hour (review 006, S6).
  const toMin = (at: number) => (at <= dayStart ? 0 : at >= dayEnd ? 1440 : minuteOfDay(at));
  const tool = activity(toolId, acts.active) ?? acts.active[0] ?? ACTIVITIES[0]!;
  const visibleActs = acts.active.filter((a) => !hidden.has(`a:${a.id}`));

  const items = useMemo<Item[]>(() => {
    const list: Item[] = [];
    const ownBlocks = new Set(blocks.filter((b) => !b.deleted).map((b) => b.id));
    for (const b of blocksOnDay(blocks, day)) {
      if (hidden.has(`b:${b.id}`)) continue;
      const a = activity(b.activityId, acts.all);
      list.push({ key: `b:${b.id}`, type: "block", name: blockTitle(b, acts.all), tone: a?.colour ?? "#51deff", from: toMin(b.start), to: toMin(b.end), block: b });
    }
    for (const e of gEvents) {
      const key = `g:${e.calendarId}/${e.id}`;
      if (e.allDay || hidden.has(key) || (e.blockId && ownBlocks.has(e.blockId))) continue;
      list.push({ key, type: "google", name: e.title, tone: GOOGLE_TONE, from: toMin(e.start), to: toMin(e.end), event: e });
    }
    if (draft) {
      const a = activity(draft.activityId, acts.all) ?? tool;
      list.push({ key: "draft", type: "draft", name: draft.todo?.title ?? a.name, tone: a.colour, from: draft.start, to: Math.min(1440, draft.start + draft.min) });
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks, gEvents, draft, day, acts, hidden]);
  const allDay = gEvents.filter((e) => e.allDay && !hidden.has(`g:${e.calendarId}/${e.id}`));
  const placed = useMemo(() => lanes(items), [items]);

  const selected: Item | null =
    selection?.type === "draft" ? items.find((i) => i.type === "draft") ?? null
    : selection?.type === "block" ? items.find((i) => i.key === `b:${selection.id}`) ?? null
    : selection?.type === "google" ? items.find((i) => i.key === selection.key) ?? null
    : null;
  const selectedAct = selected?.block ? activity(selected.block.activityId, acts.all) : selected?.type === "draft" && draft ? activity(draft.activityId, acts.all) : undefined;

  // The day view cuts something that runs past midnight; the form works on the whole of it.
  const real = selected?.block ?? selected?.event;
  const crossing = real && (real.start < dayStart || real.end > dayEnd) ? real : null;
  const startDay = crossing ? dayKey(crossing.start) : day;
  const formStart = crossing ? minuteOfDay(crossing.start) : selected?.from;
  const formMins = crossing ? wholeDays(startDay, dayKey(crossing.end)) * 1440 + minuteOfDay(crossing.end) - minuteOfDay(crossing.start)
    : selected ? selected.to - selected.from : undefined;

  // On a phone the form is below the day, so bring it into view beside what was tapped.
  const form = useRef<HTMLElement>(null);
  const chosenKey = selected?.key;
  useEffect(() => {
    if (phone && chosenKey) form.current?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosenKey]);

  // The form shows the selection's time and length.
  useEffect(() => {
    if (formStart !== undefined) { setWhenText(showClock(formStart)); setMinsText(String(formMins)); }
    else { setWhenText(""); setMinsText(String(tool.defaultMin)); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.key, formStart, formMins, tool.id]);

  /* ---------- scrolling ---------- */

  const scrollTo = (minute: number) => {
    const el = scroller.current;
    const ax = axis.current;
    // The axis sits a little below the top of the scroller, so add that gap and keep the hour label in view.
    if (el && ax) el.scrollTop = ax.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop + (ax.offsetHeight * minute) / 1440 - 12;
  };
  useEffect(() => {
    scrollTo(day === today ? Math.max(0, minuteOfDay(Date.now()) - 60) : 8 * 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);
  // Left open past midnight, "today" moves on with the clock, unless something is being planned.
  const wasToday = useRef(today);
  useEffect(() => {
    const before = wasToday.current;
    wasToday.current = today;
    if (before !== today && day === before && !draft && !selection) setDay(today);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today]);
  const goDay = (d: string) => { if (!d) return; setDay(d); setDraft(null); setSelection(null); };
  useEffect(() => {
    if (typedStart === null) return;
    scrollTo(Math.max(0, typedStart - 30));
    const clear = window.setTimeout(() => setTypedStart(null), 950);
    return () => window.clearTimeout(clear);
  }, [typedStart]);

  const jumpToNow = () => {
    if (day !== today) goDay(today);
    requestAnimationFrame(() => scrollTo(Math.max(0, minuteOfDay(Date.now()) - 60)));
  };

  /* ---------- drafting ---------- */

  const makeDraft = (start: number, a: Activity = tool) => {
    setToolId(a.id);
    setDraft({ activityId: a.id, start, min: Math.max(MIN_ACTIVITY_MINUTES, Math.min(a.defaultMin, 1440 - start)) });
    setSelection({ type: "draft" });
  };
  const draftTodo = (start: number, t: { id: string; title: string }, min = TODO_BLOCK_MIN) => {
    setDraft({ activityId: TODO_ACTIVITY.id, start, min: Math.min(min, 1440 - start), todo: { id: t.id, title: t.title } });
    setSelection({ type: "draft" });
  };
  /** A tap on an empty slot moves a to-do that is being planned; otherwise it drafts the chosen activity. */
  const tapSlot = (start: number) => (draft?.todo ? draftTodo(start, draft.todo, draft.min) : makeDraft(start));
  /** Opens one of Observatory's suggestions as a draft, to change or save. */
  const draftIdea = (idea: Idea) => {
    setDay(idea.day);
    if (idea.subject) setSubject(idea.subject);
    setToolId(idea.activityId);
    setDraft({ activityId: idea.activityId, start: idea.start, min: idea.min, idea });
    setSelection({ type: "draft" });
    setTypedStart(idea.start);
  };
  /** Drafts the same block, at the same time, on the next day. */
  const copyOn = (it: Item, b: BlockView) => {
    setDay(addDays(day, 1));
    if (b.subject) setSubject(b.subject);
    setToolId(b.activityId);
    setDraft({ activityId: b.activityId, start: it.from, min: it.to - it.from, ...(b.todoId && b.title ? { todo: { id: b.todoId, title: b.title } } : {}) });
    setSelection({ type: "draft" });
    setTypedStart(it.from);
  };
  const slotAt = (clientY: number) => {
    const r = axis.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1425, Math.floor(((clientY - r.top) / r.height) * 96) * 15));
  };
  const startOnScreen = () => {
    const el = scroller.current;
    const hourOnScreen = el && axis.current ? Math.round((el.scrollTop / axis.current.offsetHeight) * 24) + 1 : 16;
    return draft?.start ?? Math.min(23, hourOnScreen) * 60;
  };
  const pickTool = (a: Activity) => makeDraft(startOnScreen(), a);
  const pickTab = (t: Tab) => { setTab(t); void setMeta(db, TAB_KEY, t); };
  /** Links followed while Chronos is already open, and a link to one of its lists. */
  const follow = useRef<(arriving: boolean) => void>(() => undefined);
  follow.current = (arriving) => {
    if (!location.hash.startsWith("#/chronos?")) return;
    const link = readChronosLink(location.hash), list = new URLSearchParams(location.hash.split("?")[1]).get("tab");
    if (!arriving && link.day) goDay(link.day);
    if (list === "activities" || list === "day" || list === "week") { linked.current = true; pickTab(list); }
  };
  useEffect(() => {
    follow.current(true);
    const on = () => follow.current(false);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  /* ---------- saving and deleting ---------- */

  const blockBody = (a: Activity, start: number, min: number, subj: string | null, todo?: { id: string; title: string }): BlockBody => ({
    activityId: a.id,
    subject: a.subject ?? (needsSubject(a) ? subj ?? subject : null),
    start: londonInstant(startDay, start),
    end: londonInstant(startDay, start + min),
    ...(todo ? { title: todo.title, todoId: todo.id } : {}),
  });

  /** One press at a time: a double click must not save two blocks. */
  const saving = useRef(false);
  const commit = async () => {
    if (saving.current) return;
    saving.current = true;
    try { await save(); } finally { saving.current = false; }
  };
  const save = async () => {
    const start = clockToMin(whenText);
    const min = Number(minsText);
    if (start === null || !Number.isInteger(min) || min < MIN_ACTIVITY_MINUTES || (!crossing && start + min > 1440)) { notify("Choose at least 1 minute within the day."); return; }
    if (!selected) { makeDraft(start); setDraft((d) => (d ? { ...d, min } : d)); return; }

    if (selected.type === "draft") {
      const a = selectedAct ?? tool;
      const body = blockBody(a, start, min, null, draft?.todo);
      const id = newId();
      const title = blockTitle(body, acts.all);
      await createBlock(db, id, body);
      const idea = draft?.idea;
      if (idea) setIdeas((list) => list.filter((i) => i !== idea));
      setDraft(null);
      setSelection({ type: "block", id });
      await refresh();
      saving.current = false; // saved: Google can take its time without blocking the next one
      if (connected) {
        const problem = await toGoogle();
        notify(problem ? `${title} is on your plan. Google will get it on the next sync (${problem}).` : `${title} saved to Google Calendar.`);
      } else {
        sync.soon();
        notify(`${title} saved. Connect Google to add it to your calendar.`);
      }
      return;
    }
    if (selected.type === "block" && selected.block) {
      const b = selected.block;
      const a = activity(b.activityId, acts.all) ?? tool;
      const body = blockBody(a, start, min, resubject?.id === b.id ? resubject.to : b.subject, b.todoId && b.title ? { id: b.todoId, title: b.title } : undefined);
      await editBlock(db, b.id, body);
      await refresh();
      saving.current = false;
      if (connected) {
        const problem = await toGoogle();
        notify(problem ? `Block saved. Google will catch up on the next sync (${problem}).` : "Block saved to Google Calendar.");
      } else {
        sync.soon();
        notify("Block saved.");
      }
      return;
    }
    if (selected.type === "google" && selected.event) {
      const e = selected.event;
      try {
        await updateEvent({ calendarId: e.calendarId, eventId: e.id, start: londonInstant(startDay, start), end: londonInstant(startDay, start + min) });
        await loadGoogle();
        notify("Google event updated.");
      } catch (err) { fail(err); }
    }
  };

  const remove = (it: Item | null) => {
    if (!it) return;
    if (selected?.key === it.key) setSelection(draft && it.type !== "draft" ? { type: "draft" } : null);
    if (it.type === "draft") {
      const old = draft;
      setDraft(null);
      setToast({ message: "Draft deleted", undo: () => { setDraft(old); setToast(null); } });
      return;
    }
    hide(it.key);
    if (it.type === "block" && it.block) {
      const b = it.block;
      later({
        message: "Block deleted",
        undo: () => unhide(it.key),
        run: async () => {
          await deleteBlock(db, b.id);
          await refresh();
          unhide(it.key);
          if (connected) { const problem = await toGoogle(); if (problem) notify(`Block deleted. Google will catch up on the next sync (${problem}).`); }
          else sync.soon();
        },
      });
    } else if (it.type === "google" && it.event) {
      const e = it.event;
      const guests = e.guests ?? 0;
      later({
        // Deleting a meeting Dan organised cancels it for everyone, as in Google Calendar (review 006, S5).
        message: guests ? `Google event deleted. This also cancels it for ${guests === 1 ? "its guest" : `its ${guests} guests`}.` : "Google event deleted",
        undo: () => unhide(it.key),
        run: async () => {
          await deleteEvent({ calendarId: e.calendarId, eventId: e.id });
          await loadGoogle();
          unhide(it.key);
        },
      });
    }
  };

  /** Copies the weekly routine onto real days (D-068), around what is already there. */
  const planRoutine = async (days: string[], template: Slot[][]) => {
    const from = londonInstant(days[0]!, 0);
    const to = londonInstant(addDays(days[days.length - 1]!, 1), 0);
    const mine = (await loadBlocks(db)).filter((b) => !b.deleted);
    // Google's copies of deleted blocks are about to go, so only events that are not Entelechy's count as busy.
    const events = connected ? (await listEvents(from, to)).filter((e) => !e.allDay && !e.blockId) : [];
    const made: { id: string; body: BlockBody }[] = [];
    let clashes = 0;
    for (const d of days) {
      const plan = planDay(template[dowOf(d)]!, d, [...mine, ...events], Date.now());
      clashes += plan.clashes;
      for (const body of plan.blocks) made.push({ id: newId(), body });
    }
    if (made.length) await createBlocks(db, made);
    await refresh();
    const left = clashes ? ` ${clashes} left out because something is already there.` : "";
    if (!made.length) { notify(clashes ? `Nothing added.${left}` : "Nothing left to add: those slots have passed."); return; }
    const message = `${made.length} ${made.length === 1 ? "block" : "blocks"} added from your routine.${left}`;
    setToast({
      message,
      undo: () => {
        setToast(null);
        void (async () => { await deleteBlocks(db, made.map((b) => b.id)); await refresh(); if (connected) await toGoogle(); else sync.soon(); })().catch(fail);
      },
    });
    if (connected) void toGoogle().then((problem) => { if (problem) setGError((e) => e ?? problem); });
    else sync.soon();
  };

  const removeTodo = (t: Todo) => {
    const key = `t:${t.id}`;
    hide(key);
    later({
      message: "To-do deleted",
      undo: () => unhide(key),
      run: async () => { await deleteTodo(db, t.id); await refresh(); unhide(key); sync.soon(); },
    });
  };

  const saveActivity = async (id: string | null, body: ActivityBody) => {
    if (id) await editActivity(db, id, body);
    const made = id ?? (await createActivity(db, body));
    setEditor(null);
    await refresh();
    sync.soon();
    const a = { id: made, ...body };
    setToolId(made);
    makeDraft(draft?.start ?? 16 * 60, a);
  };
  const removeActivity = (a: Activity) => {
    setEditor(null);
    const key = `a:${a.id}`;
    hide(key);
    if (toolId === a.id) setToolId(visibleActs.find((x) => x.id !== a.id)?.id ?? ACTIVITIES[0]!.id);
    later({
      message: "Activity deleted",
      undo: () => unhide(key),
      run: async () => { await deleteActivity(db, a.id); await refresh(); unhide(key); sync.soon(); },
    });
  };

  /* ---------- view ---------- */

  const nowMin = day === today ? minuteOfDay(now) : null;
  const heading = !selected ? "Choose a time" : selected.type === "draft" ? "Draft block" : selected.type === "google" ? "Google event" : "Planned block";
  const commitText = !selected ? "Create draft" : selected.type === "draft" ? "Save block" : "Save changes";
  const chosenBlock = selected?.block;
  const subjectAct = selected?.type === "draft" ? selectedAct ?? tool : selectedAct;

  return (
    <div className="chronos2">
      <section className="toolbar" aria-label="Day">
        <button className="arrow" aria-label="Previous day" onClick={() => goDay(addDays(day, -1))}>‹</button>
        <button onClick={jumpToNow}>Today</button>
        <button className="arrow" aria-label="Next day" onClick={() => goDay(addDays(day, 1))}>›</button>
        <strong data-testid="day">{dayTitle(day, phone)}</strong>
        <label className="pick" title="Choose a date">
          <Icon name="chronos" />
          <input type="date" aria-label="Choose date" value={day} onChange={(e) => goDay(e.target.value)} />
        </label>
        <div className="grow" />
        {connected ? (
          <button className="g-link" onClick={() => setToast({
            message: `Connected as ${google?.account ?? "Google"}`,
          })} aria-label="Google connection">
            <i className="led" />Connected{google?.account ? ` as ${google.account}` : ""}
          </button>
        ) : google?.configured ? (
          <button className="g-link" onClick={() => void connectGoogle().catch(fail)}>Connect Google</button>
        ) : (
          <span className="g-link muted">{google ? "Google not set up on the server" : "Pair this device to connect Google"}</span>
        )}
      </section>
      {gError && <p className="g-error" role="alert">Google events could not be shown. {gError} <button className="link" onClick={() => void loadGoogle()}>Try again</button></p>}

      {ideas.length > 0 && (
        <section className="panel ideas" aria-labelledby="ideas-title">
          <div className="panel-head">
            <h2 id="ideas-title" className="panel-title">Suggested by Observatory</h2>
            <button className="link" onClick={() => setIdeas([])}>Dismiss</button>
          </div>
          <ul>
            {ideas.map((i) => (
              <li key={`${i.day} ${i.start}`}>
                <button aria-pressed={draft?.idea === i} onClick={() => draftIdea(i)}>
                  <time>{dayTitle(i.day, true)} · {showClock(i.start)} · {i.min} min</time>
                  <span>{i.text}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="hint">Choose one to see it on the day, then save it. Nothing is planned until you do.</p>
        </section>
      )}

      <div className="planner">
        <div className="rail">
          <section className="panel library" aria-labelledby="acts-title">
            <h2 id="acts-title" className="panel-title">{tab === "activities" ? "Activities" : "To-dos"}</h2>
            <div className="library-tabs" role="tablist" aria-label="Activities and to-dos">
              {(["activities", "day", "week"] as const).map((t) => (
                <button key={t} role="tab" aria-selected={tab === t} onClick={() => pickTab(t)}>{t === "activities" ? "Activities" : listName(t, day, today)}</button>
              ))}
            </div>
            {tab !== "activities" ? (
              <TodoLists list={tab} day={day} today={today} todos={todos.filter((t) => !hidden.has(`t:${t.id}`))} blocks={blocks}
                changed={refresh} fail={fail} onPlan={(t) => draftTodo(startOnScreen(), t)} onDelete={removeTodo} onDragEnd={() => setCursor(null)} />
            ) : <>
            <ul className="chips" role="listbox" aria-label="Activities">
              {visibleActs.map((a) => (
                <li key={a.id} role="option" aria-selected={a.id === tool.id} tabIndex={0} draggable className={a.id === tool.id ? "chip sel" : "chip"}
                  style={{ "--tone": a.colour } as React.CSSProperties}
                  onClick={() => pickTool(a)}
                  onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pickTool(a); } }}
                  onDragStart={(e) => { e.dataTransfer.setData("text/x-entelechy-activity", a.id); e.dataTransfer.effectAllowed = "copy"; }}
                  onDragEnd={() => setCursor(null)}>
                  <span className="grab" aria-hidden="true">⠿</span>
                  <i aria-hidden="true" />
                  <b>{a.name}</b>
                  <time>{a.defaultMin}m</time>
                  {!a.subject && <button className="more" title={`Edit or delete ${a.name}`} aria-label={`Edit or delete ${a.name}`} onClick={(e) => { e.stopPropagation(); setEditor({ id: a.id }); }}>Edit</button>}
                </li>
              ))}
            </ul>
            <button className="new" onClick={() => setEditor({ id: null })}>＋ New activity</button>
            <p className="hint">{!items.length && !allDay.length && !gError && <strong>No timed blocks shown. </strong>}{phone ? "Select an activity, then tap a time on the day." : "Drag an activity onto the day or select a time slot."}</p>
            </>}
          </section>

          <section ref={form} className="panel selection" aria-labelledby="sel-title">
            <div className="selhead">
              <h2 id="sel-title" className="panel-title">{heading}</h2>
              <h3>{selected?.name ?? tool.name}</h3>
            </div>
            {subjectAct && needsSubject(subjectAct) && (
              <label className="field">
                <small>Subject</small>
                <select aria-label="Subject" value={chosenBlock ? (resubject?.id === chosenBlock.id ? resubject.to : chosenBlock.subject ?? subject) : subject} onChange={(e) => {
                  if (chosenBlock) { setResubject({ id: chosenBlock.id, to: e.target.value }); return; }
                  setSubject(e.target.value); void setMeta(db, SUBJECT_KEY, e.target.value); }}>
                  {BLOCK_SUBJECTS.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
            )}
            <div className="inputs">
              <label><small>Start time</small><input type="time" aria-label="Start" step={60} value={whenText} onChange={(e) => {
                setWhenText(e.target.value);
                const m = clockToMin(e.target.value);
                if (m !== null && (!selected || selected.type === "draft")) {
                  if (!selected) makeDraft(m);
                  else setDraft(d => d && { ...d, start: m });
                  setTypedStart(m);
                }
              }} /></label>
              <label><small>Minutes</small><input type="number" aria-label="Minutes" min={MIN_ACTIVITY_MINUTES} max={1440} step={1} value={minsText} onChange={(e) => {
                setMinsText(e.target.value);
                const n = Number(e.target.value);
                if (Number.isInteger(n) && n >= MIN_ACTIVITY_MINUTES && selected?.type === "draft") setDraft((d) => (d ? { ...d, min: Math.min(n, 1440 - d.start) } : d));
              }} /></label>
            </div>
            {startDay !== day && <p className="hint" data-testid="starts-on">Starts on {dayTitle(startDay, true)}.</p>}
            <div className="save-destination" data-testid="save-destination">
              {selected?.type === "google" ? "Updates Google Calendar" : connected
                ? "Saves to Entelechy and syncs to Google Calendar" : "Saves to Entelechy only"}
            </div>
            <div className="operations">
              <button className="primary" onClick={() => void commit().catch(fail)}>{commitText}</button>
              <button className="danger" disabled={!selected} onClick={() => remove(selected)}>Delete</button>
            </div>
            {selected && chosenBlock && !crossing && <button className="copy-on" onClick={() => copyOn(selected, chosenBlock)}>Copy to the next day</button>}
          </section>
        </div>

        <section className="panel agenda" aria-labelledby="day-title">
          <div className="legend">
            <h2 id="day-title" className="panel-title grow">Day view</h2>
            <span><i className="google" />Google Calendar</span>
            <span><i />Entelechy</span>
            <span><i className="draft" />Draft</span>
          </div>
          {allDay.length > 0 && <p className="allday">All day: {allDay.map((e) => e.title).join(", ")}</p>}
          <div className="scroll" ref={scroller} tabIndex={0} aria-label="Full day, midnight to midnight" data-testid="day-scroll">
            <div className="axis" ref={axis} data-testid="track"
              onClick={(e) => { if (e.target === e.currentTarget) tapSlot(slotAt(e.clientY)); }}
              onDragOver={(e) => { e.preventDefault(); setCursor(slotAt(e.clientY)); }}
              onDragLeave={() => setCursor(null)}
              onDrop={(e) => {
                e.preventDefault();
                const a = activity(e.dataTransfer.getData("text/x-entelechy-activity"), acts.active);
                const todo = todos.find((t) => t.id === e.dataTransfer.getData(TODO_DRAG));
                if (a) makeDraft(slotAt(e.clientY), a);
                else if (todo) draftTodo(slotAt(e.clientY), todo);
                setCursor(null);
              }}>
              {Array.from({ length: 25 }, (_, i) => <time key={i} className="tick" style={{ top: `${(100 * i) / 24}%` }}>{showClock(i * 60)}</time>)}
              {items.map((it) => {
                const p = placed.get(it.key)!;
                const width = 100 / p.of;
                const isSel = selected?.key === it.key;
                const narrow = p.of > 1 && phone;
                return (
                  <div key={it.key} data-reveal={it.type === "draft" && typedStart === it.from} className={`block ${it.type === "draft" ? "draft" : it.type === "google" ? "gcal" : ""}${isSel ? " chosen" : ""}`}
                    role="button" tabIndex={0} aria-pressed={isSel}
                    title={`${it.name} · ${showClock(it.from)} – ${showClock(it.to)}`}
                    style={{ "--tone": it.tone, top: `${(it.from * 100) / 1440}%`, height: `max(20px, calc(${((it.to - it.from) * 100) / 1440}% - 3px))`, width: `calc(${width}% - 3px)`, left: `${width * p.lane}%` } as React.CSSProperties}
                    onClick={(e) => { e.stopPropagation(); setSelection(it.type === "draft" ? { type: "draft" } : it.type === "block" ? { type: "block", id: it.block!.id } : { type: "google", key: it.key }); }}
                    onKeyDown={(e) => { if (e.target !== e.currentTarget) return; if (e.key === "Enter") e.currentTarget.click(); if (e.key === "Delete") remove(it); }}>
                    <strong>{it.name}</strong>
                    {!narrow && it.type !== "block" && <span className={`tag${it.type === "draft" ? " drafttag" : ""}`}>{it.type === "draft" ? "DRAFT" : "GOOGLE"}</span>}
                    {!narrow && <time>{showClock(it.from)} – {showClock(it.to)}</time>}
                    <button className="cross" aria-label={`Delete ${it.name}`} onClick={(e) => { e.stopPropagation(); remove(it); }}>×</button>
                  </div>
                );
              })}
              {cursor !== null && <div key={cursor} className="cursor" style={{ top: `${(cursor * 100) / 1440}%` }}>{showClock(cursor)}</div>}
              {nowMin !== null && <div className="now" style={{ top: `${(nowMin * 100) / 1440}%` }}><time>{showClock(nowMin)}</time></div>}
            </div>
          </div>
          <div className="foot">
            <span className="hint">Europe / London　·　15-minute start slots</span>
            <span className="row">
              {connected && <button className="link" onClick={async () => { await disconnectGoogle(); setGoogle(await googleStatus()); setFromGoogle(null); notify("Google disconnected."); }}>Disconnect Google</button>}
              <button onClick={jumpToNow}>Jump to now</button>
            </span>
          </div>
        </section>
      </div>

      <WeekTemplate day={day} today={today} now={now} acts={acts} planDays={planRoutine} changed={refresh} notify={notify} />
      <SkillPlan today={today} fail={fail} />

      <div className="toast" role="status">
        {toast && <>{toast.message}{toast.undo && <button onClick={toast.undo}>Undo</button>}<button className="toast-close" aria-label="Close notice" onClick={() => setToast(null)}>×</button></>}
      </div>

      {editor && (
        <ActivityEditor
          activity={editor.id ? acts.all.find((a) => a.id === editor.id) ?? null : null}
          canDelete={visibleActs.length > 1}
          onCancel={() => setEditor(null)}
          onSave={(body) => void saveActivity(editor.id, body).catch(fail)}
          onDelete={(a) => removeActivity(a)}
        />
      )}
    </div>
  );
}

export function ActivityEditor({ activity: a, canDelete, onSave, onCancel, onDelete }: {
  activity: Activity | null;
  canDelete: boolean;
  onSave: (body: ActivityBody) => void;
  onCancel: () => void;
  onDelete: (a: Activity) => void;
}) {
  const [name, setName] = useState(a?.name ?? "");
  const [colour, setColour] = useState(a?.colour ?? "#51deff");
  const [kind, setKind] = useState<ActivityKind>(a?.kind ?? "other");
  const [mins, setMins] = useState(String(a?.defaultMin ?? 30));
  const n = Number(mins);
  const validLength = Number.isInteger(n) && n >= MIN_ACTIVITY_MINUTES && n <= 1440;
  const twin = subjectNamed(name);
  const ok = !!name.trim() && validLength && !twin;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [onCancel]);
  return (
    <div className="modal-back" onClick={onCancel}>
      <form className="panel editor" role="dialog" aria-modal="true" aria-labelledby="ed-title" onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); if (ok) onSave({ name: name.trim(), colour: colour.toLowerCase(), kind, defaultMin: n }); }}>
        <h2 id="ed-title" className="panel-title">{a ? "Edit" : "New"} activity</h2>
        <label>Name<input aria-label="Activity name" value={name} maxLength={MAX_ACTIVITY_NAME} required autoFocus aria-invalid={!!twin} aria-describedby={twin ? "name-help" : undefined} onChange={(e) => setName(e.target.value)} /></label>
        {twin && <small id="name-help" role="alert">{twin.name} is already in your activities.</small>}
        <div role="group" aria-label="Default colours" className="activity-swatches">
          {ACTIVITIES.map(({id,colour:hex,name})=>
            <button key={id} type="button" aria-label={name+" colour"} title={name+" · "+hex}
              aria-pressed={colour.toLowerCase()===hex} onClick={()=>setColour(hex)}>
              <span style={{backgroundColor:hex}}>{colour.toLowerCase()===hex?"✓":""}</span>
            </button>
          )}
        </div>
        <label>Custom colour<input aria-label="Colour" type="color" value={colour} onChange={(e) => setColour(e.target.value)} /></label>
        <label>Kind<select aria-label="Kind" value={kind} onChange={(e) => setKind(e.target.value as ActivityKind)}>
          {ACTIVITY_KINDS.map((k) => <option key={k} value={k}>{KIND_TEXT[k]}</option>)}
        </select></label>
        <label>Default length in minutes<input aria-label="Default length in minutes" type="number" min={MIN_ACTIVITY_MINUTES} max={1440} aria-invalid={!validLength} aria-describedby={!validLength ? "length-help" : undefined} required value={mins} onChange={(e) => setMins(e.target.value)} /></label>
        {!validLength && <small id="length-help" role="alert">Enter a whole number from 1 to 1440 minutes.</small>}
        <div className="row">
          <button className="primary" type="submit" disabled={!ok}>Save</button>
          <button type="button" onClick={onCancel}>Cancel</button>
        </div>
        {a && canDelete && <button type="button" className="danger wide" onClick={() => onDelete(a)}>Delete activity</button>}
      </form>
    </div>
  );
}
