/**
 * What Nexus can say about Dan's day without any AI (D-066): answers to the
 * questions he asks most ("what have I got tomorrow?", "what's next?"), and
 * the briefings it offers unasked. All of it is worked out on the device from
 * his records and his Google events, so it is instant, free and never sent
 * anywhere.
 *
 * Two rules carry over from D-062 and R5: never call a day clear when Google
 * could not be read, and never nag, compare or mention streaks.
 */
import { daysBetween, foldExams } from "../academy/revision";
import { subject } from "../academy/subjects";
import { ACTIVITIES, activity, addDays, blocksOnDay, blockTitle, foldActivities, foldBlocks, londonInstant, minuteOfDay } from "../chronos";
import { dayKey } from "../day";
import type { EntRecord, RecordKind } from "../records";
import { dowOf, foldTemplate, type Slot } from "../week-template";
import { resolveDay } from "./actions";
import { tidy, type NexusPlan } from "./commands";
import { CALENDAR_DAYS, CONTEXT_KINDS, nexusContext, type CalendarItem } from "./context";

/** Google events; null when Google is not connected, "failed" when it could not be read. */
export type Calendar = readonly CalendarItem[] | null | "failed";

export interface DayItem {
  id: string;
  title: string;
  start: number;
  end: number;
  allDay: boolean;
  /** A revision or past-paper block. */
  study: boolean;
  /** Part of the weekly routine: a block copied from it, or a lesson in it. */
  routine?: boolean;
  /** A morning or night stretch: the same every day, so the briefing leaves it out. */
  stretch?: boolean;
}

export interface DayFacts {
  now: number;
  /** Everything on a London day, all-day events first, then by start. */
  on(day: string): DayItem[];
  google: "read" | "off" | "failed";
  nextExam: { name: string; daysAway: number } | null;
  /** The top "Revise next" title. Worked out only when asked, because ranking is the slow part. */
  topTopic(): string | null;
}

/** The kinds `dayFacts` reads: checked every minute, so nothing else is loaded for it. */
export const BRIEFING_KINDS: readonly RecordKind[] = [...CONTEXT_KINDS, "template.day"];

export function dayFacts(records: readonly EntRecord[], calendar: Calendar, now: number): DayFacts {
  const today = dayKey(now);
  const activities = foldActivities(records).all;
  const blocks = foldBlocks(records);
  const template = foldTemplate(records);
  const google = Array.isArray(calendar) ? (calendar as readonly CalendarItem[]).filter((e) => !e.blockId) : [];
  const exam = foldExams(records)
    .filter((e): e is typeof e & { day: string } => !!e.day && e.day >= today)
    .sort((a, b) => (a.day < b.day ? -1 : 1))[0];
  return {
    now,
    google: calendar === null ? "off" : calendar === "failed" ? "failed" : "read",
    nextExam: exam ? { name: `${subject(exam.subject)?.name ?? exam.subject} ${exam.component}`, daysAway: daysBetween(today, exam.day) } : null,
    topTopic: () => nexusContext(records, now).reviseNext[0]?.title ?? null,
    on(day) {
      const from = londonInstant(day, 0);
      const to = londonInstant(addDays(day, 1), 0);
      const planned = blocksOnDay(blocks, day);
      const { slotOf, lessons } = routineOn(template[dowOf(day)]!, day, planned);
      const items: DayItem[] = planned.map((b) => {
        const study = ["revision", "paper"].includes(activity(b.activityId, activities)?.kind ?? "");
        const slot = slotOf.get(b.id);
        return {
          id: b.id, start: b.start, end: b.end, allDay: false, study,
          // "Legs" says more than "Workout"; a subject says more than "Lunch revision".
          title: slot && !study ? cleanTitle(slot.title) : spokenTitle(blockTitle(b, activities)),
          ...(slot ? { routine: true } : {}), ...(STRETCHES.includes(b.activityId) ? { stretch: true } : {}),
        };
      });
      for (const e of google) {
        // Google's all-day events run from midnight to midnight UTC, whatever the season.
        const here = e.allDay
          ? new Date(e.start).toISOString().slice(0, 10) <= day && new Date(e.end).toISOString().slice(0, 10) > day
          : e.end > from && e.start < to;
        if (here) items.push({ id: `${e.start}:${e.title}`, title: cleanTitle(e.title), start: e.start, end: e.end, allDay: e.allDay, study: false });
      }
      // Something else at that time means the lesson is off, or already in Google under its own name.
      const taken = items.filter((i) => !i.allDay);
      for (const s of lessons) {
        const start = londonInstant(day, s.start);
        const end = londonInstant(day, s.end);
        if (!taken.some((i) => i.start < end && i.end > start)) items.push({ id: `lesson:${start}`, title: cleanTitle(s.title), start, end, allDay: false, study: false, routine: true });
      }
      return items.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start - b.start);
    },
  };
}

/* ---------- the weekly routine ---------- */

const STRETCHES = ACTIVITIES.filter((a) => /stretch/i.test(a.name)).map((a) => a.id);

/**
 * How a day's plan matches the weekly routine. The routine is only a guide
 * (D-068), so it counts on a day only once Dan has copied it there: at least
 * half its activity slots are on the plan at their own times. That keeps
 * lessons out of holidays without anyone keeping a list of term dates.
 */
function routineOn(slots: readonly Slot[], day: string, planned: readonly { id: string; activityId: string; start: number }[]): { slotOf: Map<string, Slot>; lessons: Slot[] } {
  const slotOf = new Map<string, Slot>();
  const active = slots.filter((s) => s.activityId);
  for (const s of active) {
    const block = planned.find((b) => b.activityId === s.activityId && b.start === londonInstant(day, s.start));
    if (block) slotOf.set(block.id, s);
  }
  if (!slotOf.size || slotOf.size * 2 < active.length) return { slotOf: new Map(), lessons: [] };
  return { slotOf, lessons: slots.filter((s) => !s.activityId && /\blessons?\b/i.test(s.title)) };
}

/* ---------- saying things aloud ---------- */

const cleanTitle = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 80) || "something untitled";

/** "Revision · AQA Maths" is a label; aloud it is "AQA Maths revision". */
function spokenTitle(title: string): string {
  const [what, about] = title.split(" · ");
  return cleanTitle(about ? `${about} ${what!.toLowerCase()}` : title);
}

/** "1:40", "9", "7 am", "8:30 pm": am or pm only where the hour alone could mislead. */
export function spokenTime(at: number): string {
  const m = minuteOfDay(at);
  const h = Math.floor(m / 60);
  const clock = `${h % 12 || 12}${m % 60 ? `:${String(m % 60).padStart(2, "0")}` : ""}`;
  return h < 8 ? `${clock} am` : h >= 20 ? `${clock} pm` : clock;
}

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
export const count = (n: number) => WORDS[n] ?? String(n);
export const andList = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** One of a few lines, the same one all day, so a repeat never sounds random. */
function pick(lines: readonly string[], day: string): string {
  let h = 0;
  for (const c of day) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return lines[h % lines.length]!;
}

const CLEAR = [
  "A clear day. I shall resist the urge to fill it.",
  "Nothing in the book. Suspicious, but I'll allow it.",
  "Not a thing planned. The day is entirely yours.",
];
const FULL = [
  "A full card. I have taken the liberty of not adding to it.",
  "Quite the programme. I'd suggest comfortable shoes.",
  "A busy one, but nothing beyond you.",
];

function greeting(now: number): string {
  const h = minuteOfDay(now) / 60;
  return `Good ${h >= 4 && h < 12 ? "morning" : h >= 12 && h < 17 ? "afternoon" : "evening"}, Daniel.`;
}

/** "Maths at 1:40, then Work at 5, and two more after that". At most three are named. */
function runThrough(items: readonly DayItem[]): string {
  const named = items.slice(0, items.length === 4 ? 4 : 3).map((i) => `${i.title} at ${spokenTime(i.start)}`);
  const more = items.length - named.length;
  return named.join(", then ") + (more ? `, and ${count(more)} more after that` : "");
}

/** "Legs at 6:05 am, Maths lesson at 11:45 and Piano at 6, plus three study sessions from 9:20". */
function routineLine(items: readonly DayItem[]): string {
  const parts = items.some((i) => !i.stretch) ? items.filter((i) => !i.stretch) : items;
  const study = parts.filter((i) => i.study);
  const grouped = study.length > 1;
  const rest = grouped ? parts.filter((i) => !i.study) : parts;
  const named = rest.slice(0, rest.length === 5 ? 5 : 4).map((i) => `${i.title} at ${spokenTime(i.start)}`);
  if (rest.length > named.length) named.push(`${count(rest.length - named.length)} more`);
  const sessions = grouped ? `${count(study.length)} study sessions from ${spokenTime(study[0]!.start)}` : "";
  return [andList(named), sessions].filter(Boolean).join(", plus ");
}

const caveat = (f: DayFacts) =>
  f.google === "failed" ? "I couldn't reach your Google Calendar, so there may be more."
    : f.google === "off" ? "Google Calendar isn't connected, so I can only vouch for Chronos."
      : "";

const examLine = (e: NonNullable<DayFacts["nextExam"]>) =>
  e.daysAway === 0 ? `${e.name} is today. The very best of luck, sir.` : `${e.name} is ${e.daysAway === 1 ? "tomorrow" : `${e.daysAway} days away`}.`;

const say = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/** The day at a glance, with a greeting. */
export function dayBriefing(f: DayFacts): string {
  const today = dayKey(f.now);
  const items = f.on(today);
  const allDay = items.filter((i) => i.allDay);
  const current = items.find((i) => !i.allDay && i.start <= f.now && i.end > f.now);
  const ahead = items.filter((i) => !i.allDay && i.start > f.now);
  const routine = ahead.filter((i) => i.routine);
  const others = ahead.filter((i) => !i.routine);
  const examSoon = f.nextExam && f.nextExam.daysAway <= 28 ? f.nextExam : null;
  // Suggest one topic only when an exam is near and no study is planned.
  const topic = examSoon && examSoon.daysAway > 0 && !items.some((i) => i.study) ? f.topTopic() : null;
  const empty = !items.length;
  return say(
    greeting(f.now),
    allDay.length > 0 && `${andList(allDay.map((i) => i.title))} ${allDay.length === 1 ? "runs" : "run"} all day.`,
    current && `${current.title} ${/lessons$/i.test(current.title) ? "are" : "is"} on until ${spokenTime(current.end)}.`,
    others.length > 0 && `You've got ${runThrough(others)}.`,
    routine.length > 0 && `${others.length ? "Then there's your routine" : current ? "Still to come on your routine" : "On your routine today"}: ${routineLine(routine)}.`,
    !ahead.length && !empty && f.google === "read" && (current ? "Nothing after that." : allDay.length ? "Otherwise, nothing planned." : "Nothing further today."),
    empty && (f.google === "read" ? pick(CLEAR, today) : "Nothing on your Chronos plan."),
    others.length >= 5 && pick(FULL, today),
    caveat(f),
    examSoon && examLine(examSoon),
    topic && `If you revise one thing, make it ${topic}.`,
  );
}

/* ---------- questions ---------- */

export type Question =
  | { ask: "briefing" | "next" | "exam" | "revise" | "time" | "thanks" | "hello" | "enough" | "goodnight" | "date" | "how" | "help" | "nothing" }
  | { ask: "day"; day: string; evening: boolean };

const DAY = "(today|tonight|this evening|tomorrow|(?:on |this )?(?:mon|tues|wednes|thurs|fri|satur|sun)day)";
const ON = "(?: (?:on|planned|scheduled|happening|going on|coming up|in|for|my|calendar|diary|plan|schedule))*";
const DAY_QUESTION = new RegExp(`^(?:whats|what is|what do i have|what have i got|what am i doing|do i have anything|have i got anything|anything|is there anything)${ON} ${DAY}$`);

/** Recognises a question Core can answer by itself, or returns null. Like parseCommand, it never guesses. */
export function parseQuestion(said: string, now: number): Question | null {
  const t = tidy(said).replace(/[?,]/g, "").replace(/\b(?:tmrw|tmr)\b/g, "tomorrow").replace(/ (?:nexus|sir|mate)$/, "").trim();
  if (/^(?:good )?(?:morning|afternoon|evening)$|^(?:brief me|(?:my |the )?(?:daily |morning )?briefing|give me (?:my|the|a) (?:daily |morning )?briefing)$|^(?:whats|hows|how is) my day(?: look(?:ing)?)?(?: like)?(?: today)?$/.test(t)) return { ask: "briefing" };
  if (/^(?:whats|what is|what do i have|what have i got) (?:on )?(?:next|up next|coming up)(?: today)?$|^whens my next (?:thing|event|lesson|block)$/.test(t)) return { ask: "next" };
  if (/^(?:whens|when is|whats|what is) my next exam$|^how (?:long|many days)(?: is it)?(?: left)? (?:until|till|to|before) my (?:next )?exams?$/.test(t)) return { ask: "exam" };
  if (/^what should i (?:revise|study)(?: next| today| now| tonight)?$/.test(t)) return { ask: "revise" };
  if (/^(?:what time is it|whats the time)$/.test(t)) return { ask: "time" };
  if (/^(?:whats|what is) (?:the |todays )date(?: today)?$|^(?:what day is it|whats today)(?: today)?$/.test(t)) return { ask: "date" };
  if (/^(?:how are you|how are you doing|hows it going|you ok(?:ay)?|are you ok(?:ay)?)(?: today)?$/.test(t)) return { ask: "how" };
  if (/^(?:help|help me|what (?:can you )?do|what can i (?:say|ask)(?: you)?)$/.test(t)) return { ask: "help" };
  if (/^(?:yes|yeah|yep|yup|confirm|confirm it)$/.test(t)) return { ask: "nothing" };
  if (/^(?:(?:great|ok|okay|perfect|lovely|brilliant|nice|cool|amazing|alright|yes|yeah) )?(?:thanks|thank you|cheers|ta)(?: very much| a lot| so much)?$/.test(t)) return { ask: "thanks" };
  if (/^(?:hello|hi|hey|you there|are you there|you up)$/.test(t)) return { ask: "hello" };
  if (/^(?:never ?mind|thats all|that is all|thats it|nothing|stop|stop listening|forget it|cancel|go away|no|nope|(?:no )?nothing else|(?:no|nope) (?:thanks|thank you|im good|im done)|im done|im good|(?:(?:no|nope|ok|okay) )?thats (?:all|it|everything|fine|great|perfect)(?: for now)?(?: thanks| thank you| cheers)?|all good|ok|okay|cool|great|perfect|nice|alright|lovely|brilliant|(?:good)?bye(?: bye)?|see you(?: later)?)$/.test(t)) return { ask: "enough" };
  if (/^(?:good ?night|night)$/.test(t)) return { ask: "goodnight" };
  if (/^(?:what have i got on|what do i have on|whats on)$/.test(t)) return { ask: "day", day: dayKey(now), evening: false };
  const m = DAY_QUESTION.exec(t);
  if (!m) return null;
  const word = m[1]!.replace(/^(?:on|this) (?=\w+day$)/, "");
  const day = resolveDay(word, now);
  // Beyond these days the calendar has not been read, so Core leaves it alone.
  if (!day || day >= addDays(dayKey(now), CALENDAR_DAYS)) return null;
  return { ask: "day", day, evening: word === "tonight" || word === "this evening" };
}

/** Whether answering needs Google events. */
export const needsCalendar = (q: Question) => ["briefing", "next", "day", "goodnight"].includes(q.ask);

export function answerQuestion(q: Question, f: DayFacts): NexusPlan {
  const reply = (text: string, end = false): NexusPlan => ({ actions: [], reply: text, ...(end ? { end } : {}) });
  const today = dayKey(f.now);
  switch (q.ask) {
    case "briefing": return reply(dayBriefing(f));
    case "time": return reply(`${spokenClock(f.now)}, sir.`);
    case "thanks": return reply(pick(["My pleasure, sir.", "Not at all, sir.", "All part of the service, sir."], today + minuteOfDay(f.now)), true);
    case "date": return reply(`${new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" }).format(f.now).replace(",", "")}, sir.`);
    case "how": return reply("All systems steady, sir. And yours to command.");
    case "help": return reply("I can log workouts, plan your day, run the timer, keep your lists and tell you what's next, sir.");
    case "nothing": return reply("Nothing is waiting for a yes, sir.");
    case "hello": return reply(pick(["At your service, sir.", "Present and correct, sir.", "Always, sir."], today + minuteOfDay(f.now)));
    case "enough": return reply("Very good, sir.", true);
    case "goodnight": return reply(say("Good night, Daniel.", tomorrowLine(f)), true);
    case "exam": return reply(!f.nextExam ? "No exam dates in Academy, sir." : f.nextExam.daysAway === 0 ? examLine(f.nextExam) : examLine(f.nextExam).replace(/\.$/, ", sir."));
    case "revise": {
      const topic = f.topTopic();
      return reply(topic ? `${topic}, sir. It tops your Revise next list.` : "Nothing is flagged in Academy, sir. A rare luxury.");
    }
    case "next": {
      const current = f.on(today).find((i) => !i.allDay && i.start <= f.now && i.end > f.now);
      const next = f.on(today).find((i) => !i.allDay && i.start > f.now);
      const now = current ? `${current.title} is on until ${spokenTime(current.end)}.` : "";
      if (next) return reply(say(now, `${next.title} at ${spokenTime(next.start)}, sir.`, f.google === "read" ? "" : caveat(f)));
      return reply(say(now, f.google === "read" ? `Nothing ${current ? "after that" : "else"} today, sir.` : "Nothing further on your Chronos plan today, sir.", caveat(f)));
    }
    case "day": {
      const evening = londonInstant(q.day, 17 * 60);
      const items = f.on(q.day).filter((i) => i.allDay || (i.end > f.now && (!q.evening || i.end > evening)));
      const when = q.evening ? "This evening" : q.day === today ? "Today" : q.day === addDays(today, 1) ? "Tomorrow" : weekday(q.day);
      if (!items.length) return reply(f.google === "read" ? `${when} is clear, sir.` : say(`Nothing on your Chronos plan ${when === "Today" || when === "Tomorrow" || q.evening ? when.toLowerCase() : `on ${when}`}, sir.`, caveat(f)));
      const allDay = items.filter((i) => i.allDay).map((i) => i.title);
      const timed = items.filter((i) => !i.allDay);
      const current = timed.find((i) => i.start <= f.now);
      const ahead = timed.filter((i) => i.start > f.now);
      const parts = [
        allDay.length ? `${andList(allDay)} all day` : "",
        current ? `${current.title} until ${spokenTime(current.end)}` : "",
        ahead.length ? runThrough(ahead) : "",
      ].filter(Boolean);
      return reply(say(`${when}: ${parts.join(", then ")}, sir.`, caveat(f)));
    }
  }
}

export const weekday = (day: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

/** The full clock time with am or pm, for "what time is it". */
function spokenClock(at: number): string {
  const m = minuteOfDay(at);
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}${m % 60 ? `:${String(m % 60).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
}

function tomorrowLine(f: DayFacts): string {
  const items = f.on(addDays(dayKey(f.now), 1)).filter((i) => !i.allDay);
  if (!items.length) return "";
  const rest = items.length - 1;
  return `Tomorrow opens with ${items[0]!.title} at ${spokenTime(items[0]!.start)}${rest ? `, with ${count(rest)} more to follow` : ""}.`;
}

/* ---------- briefings nobody asked for ---------- */

export interface Briefing {
  /** Starts with the day, so each is given once and old ones can be forgotten. */
  id: string;
  text: string;
}

/** How long before something starts Nexus mentions it. */
export const HEADS_UP_MIN = 10;

/**
 * The one thing worth saying unprompted now, if anything: something about to
 * start, the day's first briefing (05:00–17:00), or a look at tomorrow
 * (20:00–22:30). Each is given once. Silent when there is nothing to report,
 * so an empty calendar never produces chatter.
 */
export function briefingDue(f: DayFacts, given: readonly string[]): Briefing | null {
  const today = dayKey(f.now);
  const minute = minuteOfDay(f.now);
  const fresh = (id: string) => !given.includes(id);

  const soon = f.on(today).find((i) => !i.allDay && i.start > f.now && i.start - f.now <= HEADS_UP_MIN * 60_000 && fresh(`${today}:soon:${i.id}`));
  const dayDue = minute >= 5 * 60 && minute < 17 * 60 && fresh(`${today}:day`);
  // The day's briefing already names what is next, so it goes first.
  if (dayDue) {
    const something = f.on(today).some((i) => i.allDay || i.end > f.now) || (f.nextExam !== null && f.nextExam.daysAway <= 14);
    if (something) return { id: `${today}:day`, text: dayBriefing(f) };
  }
  if (soon) {
    const mins = Math.max(1, Math.round((soon.start - f.now) / 60_000));
    return { id: `${today}:soon:${soon.id}`, text: `${soon.title} in ${count(mins)} minute${mins === 1 ? "" : "s"}, sir.` };
  }
  if (minute >= 20 * 60 && minute <= 22 * 60 + 30 && fresh(`${today}:evening`)) {
    const line = tomorrowLine(f);
    if (line) return { id: `${today}:evening`, text: `${greeting(f.now)} ${line}` };
  }
  return null;
}
