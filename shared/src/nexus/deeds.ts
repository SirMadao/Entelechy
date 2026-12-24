/**
 * Everyday actions Nexus does at once when Dan says them plainly (D-090):
 * to-dos, the focus timer and the sleep button. Each only does what one tap
 * in the app does. They are read on the device, never by the AI, and nothing
 * here is sent to it.
 *
 * As with commands, Core never guesses: a phrase it is unsure of is null.
 */
import { addDays, mondayOf, subjectNamed, TODO_ACTIVITY, type Activity } from "../chronos";
import { dayKey } from "../day";
import { MAX_TODO_TITLE, todoDate, todosForDay, todosForWeek, type Todo, type TodoList } from "../todos";
import { resolveDay } from "./actions";
import { andList, count, weekday } from "./briefing";
import { tidy } from "./commands";

export interface FocusRequest {
  /** An activity to time, or null for a subject alone or general focus. */
  activity: Activity | null;
  /** The subject's calendar label, e.g. "AQA Maths". */
  subject: string | null;
  /** Minutes, null to count up, or undefined for Sanctuary's usual length. */
  minutes: number | null | undefined;
  pomodoro: boolean;
}

export type Deed =
  | { ask: "todo.add"; title: string; list: TodoList; on: string; reminder: boolean }
  /** `sure`: Dan named the list, so it can only be a to-do. */
  | { ask: "todo.tick"; title: string; sure: boolean }
  | { ask: "todo.list"; list: TodoList; on: string }
  | ({ ask: "timer.start" } & FocusRequest)
  | { ask: "timer.pause" | "timer.resume" | "timer.stop" | "timer.left" | "sleep" | "wake" | "undo" };

const WEEKDAY = "(?:mon|tues|wednes|thurs|fri|satur|sun)day";
const WHEN = `today|tonight|tomorrow|this week|next week|(?:on |next )?${WEEKDAY}`;
/** "my to-do list", "tomorrow's list", "the weekly to-dos", as speech recognition may write them. */
const LIST = `(?:my |the )?(?:(today|tomorrow|this week|next week|week|weekly|daily|${WEEKDAY})(?:['’]?s)? )?(?:to[- ]?do(?:['’]?s)?(?: lists?)?|list)`;
const re = (pattern: string) => new RegExp(`^${pattern}$`, "i");

/** Dan's own words without the wake word and courtesies. Unlike `tidy`, it keeps his capitals and numbers. */
export const asSaid = (said: string) => said.replace(/\s+/g, " ").trim()
  .replace(/^(?:(?:hey|ok|okay|yoo?),? )?nexus[,:.!]? /i, "")
  .replace(/^(?:(?:please|can you|could you|will you|would you),? )+/i, "")
  .replace(/[.!?]+$/, "").replace(/,? (?:please|nexus)$/i, "").trim();

export function listFor(when: string | undefined, now: number): { list: TodoList; on: string } | null {
  const today = dayKey(now);
  const w = (when ?? "today").toLowerCase();
  if (w === "next week") return { list: "week", on: addDays(mondayOf(today), 7) };
  if (/week/.test(w)) return { list: "week", on: mondayOf(today) };
  const day = w === "daily" ? today : resolveDay(w, now);
  return day ? { list: "day", on: todoDate("day", day, today) } : null;
}

function addTodo(said: string, now: number): Deed | null {
  const make = (words: string, when: string | undefined, reminder = false): Deed | null => {
    let title = words.trim();
    if (!when) {
      const m = re(`(.+?) (?:for )?(${WHEN})`).exec(title);
      if (m) [title, when] = [m[1]!, m[2]];
    }
    title = title.replace(/^["“'‘]|["”'’]$/g, "").trim();
    const to = listFor(when, now);
    if (!to || !title || title.length > MAX_TODO_TITLE) return null;
    return { ask: "todo.add", title: title[0]!.toUpperCase() + title.slice(1), ...to, reminder };
  };
  let m = re(`(?:add|put|stick|pop|write) (.+?) (?:down )?(?:to|on|onto|in|into) ${LIST}(?: (?:for )?(${WHEN}))?`).exec(said);
  if (m) return make(m[1]!, m[3] ?? m[2]);
  m = re(`(?:add|make|create) (?:(?:a|an|new|another) )*to[- ]?do(?: item)?(?: (?:for )?(${WHEN}))?(?:[:,]| to| called| saying)? (.+)`).exec(said);
  if (m) return make(m[2]!, m[1]);
  m = re(`remind me (?:(${WHEN}) )?to (.+)`).exec(said);
  // To-dos have no alarm, so a reminder at a time is not something Core can promise.
  if (m && !/\b(?:at|in|by|before|after|when|every) (?:\d|an? |half|noon|midnight|i\b|day|morning|evening|night|week)/i.test(m[2]!)) return make(m[2]!, m[1], true);
  return null;
}

function todos(said: string, now: number): Deed | null {
  const add = addTodo(said, now);
  if (add) return add;
  const read = re(`(?:(?:what['’]?s|what is|what are|what do i have|what have i got)(?: still)?(?: left)?|read(?: me)?(?: out)?|tell me(?: what['’]?s)?|go through|list)(?: (?:on|from))? ${LIST}(?: (?:for )?(${WHEN}))?`).exec(said)
    ?? re(`(?:what['’]?s|what is|what have i got) left(?: to do)?(?: (?:on|for))? (today|this week)`).exec(said);
  if (read) {
    const to = listFor(read[2] ?? read[1], now);
    return to && { ask: "todo.list", ...to };
  }
  const off = re(`(?:tick|check|cross|mark) (?:off )?(.+?)(?: off| as (?:done|complete|finished)| done)?(?: (?:on|from|off) ${LIST})?`).exec(said);
  if (off) return { ask: "todo.tick", title: off[1]!, sure: / list$|to[- ]?do(?:['’]?s)?$/i.test(said) };
  const did = re(`(?:i['’]?ve |i have |i )?(?:done|did|finished|completed) (.+)`).exec(said) ?? re(`(.+?) (?:is|are) (?:done|finished)`).exec(said);
  return did ? { ask: "todo.tick", title: did[1]!, sure: false } : null;
}

/* ---------- the focus timer ---------- */

/** Takes a length out of a phrase: "for 45 minutes", "an hour and a half", "half an hour". */
function lengthIn(t: string): [minutes: number | null, rest: string] {
  const lengths: [RegExp, (m: RegExpExecArray) => number][] = [
    [/\b(?:for )?(?:a )?half (?:an )?hour\b/, () => 30],
    [/\b(?:for )?(an?|\d) hours? and (?:a )?half\b/, (m) => (Number(m[1]) || 1) * 60 + 30],
    [/\b(?:for )?(\d) and (?:a )?half hours?\b/, (m) => Number(m[1]) * 60 + 30],
    [/\b(?:for )?(an?|\d{1,2})[- ]?(?:hours?|hrs?)(?:(?: and)? (\d{1,2})(?: ?(?:minutes?|mins?))?)?\b/, (m) => (Number(m[1]) || 1) * 60 + Number(m[2] ?? 0)],
    [/\b(?:for )?(\d{1,3})[- ]?(?:minutes?|mins?)\b/, (m) => Number(m[1])],
  ];
  for (const [r, minutes] of lengths) {
    const m = r.exec(t);
    if (m) return [minutes(m), `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`.replace(/\s+/g, " ").trim()];
  }
  return [null, t];
}

const FILLER = new Set("sanctuary sanctuarys go going running up a an the my me on of in for with some now new doing timing timer session focus focusing study studying revise revising revision practise practising practice work block pomodoro round stopwatch".split(" "));
const SIGNAL = /\b(?:timer|sanctuary|session|focus(?:ing)?|study(?:ing)?|revis(?:e|ing|ion)|pomodoro|stopwatch)\b/;

function timer(t: string, activities: readonly Activity[]): Deed | null {
  const IT = "(?: (?:the|my|this))?(?: (?:focus|study))? (?:timer|session|focus|stopwatch|pomodoro)";
  if (re(`(?:pause|hold)(?:${IT})?`).test(t)) return { ask: "timer.pause" };
  if (re(`(?:resume|unpause|carry on|keep going|continue)(?:${IT})?|(?:continue|carry on with|restart)${IT}`).test(t)) return { ask: "timer.resume" };
  if (re(`(?:stop|end|finish|im done with|ive finished)${IT}|(?:stop|finish) (?:focusing|studying|revising)`).test(t)) return { ask: "timer.stop" };
  if (re(`how (?:long|much time|many minutes)(?: (?:is|have i got|do i have))? left(?: (?:on|in|of)${IT})?|(?:hows|how is)${IT}(?: going| doing)?|how long have i been (?:going|focusing|studying|revising)`).test(t)) return { ask: "timer.left" };

  const verb = /^(?:start|begin|set|lets|time|focus|new)\b/.exec(t) ?? /^(?:get|put|run|give me|i need|i want|make)\b(?=.*\b(?:timer|stopwatch|pomodoro)\b)/.exec(t);
  if (!verb) return null;
  // Number words arrive one at a time: "forty five" is "40 5" by now.
  const joined = t.replace(/\b([2-6]0) ([1-9])\b/g, (_, a: string, b: string) => String(Number(a) + Number(b)));
  const [minutes, timed] = lengthIn(joined);
  let rest = timed.replace(/^(?:start|begin|set|lets|time|new|get|put|run|give me|i need|i want|make)\b(?: (?:start|do))?/, "").replace(/\s+/g, " ").trim();

  // The longest name wins, so "further maths" is never read as "maths".
  let subject: string | null = null;
  let activity: Activity | null = null;
  const words = rest.split(" ");
  find: for (let n = Math.min(4, words.length); n > 0; n--) {
    for (let i = 0; i + n <= words.length; i++) {
      const name = words.slice(i, i + n).join(" ");
      const s = name.length > 1 ? subjectNamed(name) : undefined;
      if (s) {
        subject = s.subject;
        words.splice(i, n);
        break find;
      }
    }
  }
  rest = words.join(" ");
  const named = activities.filter((a) => !a.subject && a.id !== TODO_ACTIVITY.id && a.name.toLowerCase() !== "revision")
    .map((a) => ({ a, name: tidy(a.name) })).sort((x, y) => y.name.length - x.name.length)
    .find(({ name }) => name && ` ${rest} `.includes(` ${name} `));
  if (named && (!subject || named.a.kind === "paper")) {
    activity = named.a;
    rest = ` ${rest} `.replace(` ${named.name} `, " ").trim();
  } else if (/\b(?:public )?speaking\b/.test(rest)) {
    activity = activities.find((a) => a.name === "Public speaking") ?? null;
    if (activity) rest = rest.replace(/\b(?:public )?speaking\b/, "").trim();
  }
  if (!rest.split(/\s+/).every((w) => !w || FILLER.has(w))) return null;
  if (!subject && !activity && !SIGNAL.test(t)) return null;
  if (minutes !== null && (minutes < 1 || minutes > 600)) return null;
  const pomodoro = /\bpomodoro\b/.test(t);
  if (pomodoro && minutes !== null && minutes !== 25) return null;
  return { ask: "timer.start", activity, subject, minutes: pomodoro ? 25 : /\bstopwatch\b/.test(t) ? null : minutes ?? undefined, pomodoro };
}

/* ---------- sleep ---------- */

function sleep(t: string): Deed | null {
  if (/^(?:im |i am )?(?:going|off|heading) to (?:sleep|bed)(?: now)?$|^(?:tap|press|start) (?:the |my )?sleep(?: button| timer)?$/.test(t)) return { ask: "sleep" };
  if (/^(?:im|i am) (?:awake|up)(?: now)?$|^i(?:ve| have)? (?:just )?(?:woke|woken) up$/.test(t)) return { ask: "wake" };
  return null;
}

/** An everyday action in what Dan said, or null. */
export function parseDeed(said: string, now: number, activities: readonly Activity[]): Deed | null {
  const t = tidy(said).replace(/[,]/g, "").replace(/ (?:nexus|sir|mate|now)$/, "").trim();
  if (/^(?:undo|undo (?:that|it|the last one)|take that back)$/.test(t)) return { ask: "undo" };
  return sleep(t) ?? timer(t, activities) ?? todos(asSaid(said), now);
}

/* ---------- to-dos in words ---------- */

const norm = (s: string) => s.toLowerCase().replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").replace(/^ ?(?:the|my|a|an) /, "").trim();

/** Unfinished to-dos Dan can mean now: today's list and this week's, with anything carried. */
const openNow = (list: readonly Todo[], today: string): Todo[] => {
  const week = todosForWeek(list, today, today);
  return [...todosForDay(list, today, today), ...week.items, ...week.left].filter((t) => t.doneAt === null);
};

/** The to-dos he means: the one with exactly that name, else those holding every word he said. */
export function findTodos(said: string, list: readonly Todo[], now: number): { exact: boolean; found: Todo[] } {
  const open = openNow(list, dayKey(now));
  const want = norm(said);
  const exact = open.filter((t) => norm(t.title) === want);
  if (exact.length) return { exact: true, found: exact.slice(0, 1) };
  const words = want.split(" ").filter(Boolean);
  return { exact: false, found: words.length ? open.filter((t) => { const has = norm(t.title).split(" "); return words.every((w) => has.includes(w)); }) : [] };
}

/** "today's list", "this week's list", "Thursday's list". */
export function todoListName(list: TodoList, on: string, now: number): string {
  const today = dayKey(now);
  if (list === "week") return on === mondayOf(today) ? "this week's list" : "next week's list";
  return on === today ? "today's list" : on === addDays(today, 1) ? "tomorrow's list" : `${weekday(on)}'s list`;
}

const MOST_READ = 6;

/** The list read out: what is left, then how it is going. */
export function sayTodos(all: readonly Todo[], list: TodoList, on: string, now: number): string {
  const today = dayKey(now);
  const items: readonly Todo[] = list === "day" ? todosForDay(all, on, today) : todosForWeek(all, on, today).items;
  const left = items.filter((t) => t.doneAt === null);
  const name = todoListName(list, on, now);
  const start = name[0]!.toUpperCase() + name.slice(1);
  if (!items.length) return `${start} is empty, sir.`;
  if (!left.length) return `${start} is done, sir. All ${count(items.length)} of them.`.replace("All one of them.", "One out of one.");
  const said = left.slice(0, MOST_READ).map((t) => t.title);
  if (left.length > MOST_READ) said.push(`${count(left.length - MOST_READ)} more`);
  const n = count(left.length);
  return `${n[0]!.toUpperCase()}${n.slice(1)} left on ${name}, sir: ${andList(said)}.`;
}
