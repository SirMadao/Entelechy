/**
 * What Nexus can say about Dan's study time and Skills without any AI
 * (D-083): "how much maths did I do this week?", "how's my chess going?",
 * "what should I practise?". The figures are the ones Observatory's graphs
 * and the Skills screens show, so the two never disagree.
 *
 * Like the rest of Core it never guesses: a question is answered only when
 * every word of it is understood. Session notes, pieces, projects, talks and
 * game mistakes are not read here at all.
 */
import { addDays, londonInstant, minuteOfDay, mondayOf, type Activity, type BlockView } from "../chronos";
import { addMonths, between, focusPieces, graphDay, lastDay, NO_SUBJECT, shares, totalMs, type Piece } from "../focus-graphs";
import { hoursInWords, type TimedSession } from "../observatory";
import { levelOf, poolOf, practiceRows, skillNamed, skillTrack, SKILL_INFO, SKILLS, splitTask, weekMs, type PracticeRow, type Skill, type SkillData } from "../skills";
import { trackNow, type Track } from "../tracks";
import { liveSession } from "../xp";
import { andList, count, weekday, type Question } from "./briefing";
import { tidy, type NexusPlan } from "./commands";

/* ---------- the questions ---------- */

export type Topic =
  /** Revision and past papers together. */
  | { kind: "study" }
  /** Everything Observatory counts as focus: study and practice. */
  | { kind: "focus" }
  | { kind: "papers" } | { kind: "practice" }
  | { kind: "skill"; skill: Skill }
  /** A subject or an activity, by the name the graphs use. */
  | { kind: "named"; name: string };
/** Days as the graphs count them, 04:00 to 04:00. */
export interface Period { from: string; to: string; label: string; current: boolean }
export type StudyQuestion =
  | { ask: "time"; topic: Topic; period: Period }
  | { ask: "split"; period: Period }
  | { ask: "compare"; topic: Topic }
  | { ask: "progress" | "task" | "level"; skill: Skill | null }
  | { ask: "rating" };
/** Anything Core can answer, so a follow-up can build on it. */
export type Asked = { about: "day"; q: Question } | { about: "study"; q: StudyQuestion };

const SUBJECT_WORDS: Record<string, string> = {
  "further maths": "Edexcel Further Maths", "further math": "Edexcel Further Maths", fm: "Edexcel Further Maths",
  maths: "AQA Maths", math: "AQA Maths", "computer science": "OCR Computer Science", computing: "OCR Computer Science", cs: "OCR Computer Science",
};
const SPOKEN: Record<string, string> = { "AQA Maths": "Maths", "Edexcel Further Maths": "Further Maths", "OCR Computer Science": "Computer Science", [NO_SUBJECT]: "study with no subject set" };
const spoken = (name: string) => SPOKEN[name] ?? name;
const SKILL_WORDS: Record<string, Skill> = { piano: "piano", chess: "chess", electronics: "electronics", "public speaking": "speaking", speaking: "speaking", philosophy: "philosophy" };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Takes the first match out of a phrase. */
function take(t: string, re: RegExp): [match: string | null, rest: string] {
  const m = re.exec(t);
  return m ? [m[1] ?? m[0], `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`.replace(/\s+/g, " ").trim()] : [null, t];
}

const PERIOD = /\b(?:(?:so far|on|in|for|over|during) )*((?:the )?(?:last|past) (?:7 days|30 days)|today|yesterday|(?:this|last) (?:week|month|year)|(?:last )?(?:mon|tues|wednes|thurs|fri|satur|sun)day)(?: so far)?\b/;
function periodFrom(words: string, today: string): Period {
  const w = words.replace(/^the /, "");
  const monday = mondayOf(today);
  const month = today.slice(0, 7);
  const year = Number(today.slice(0, 4));
  const now = (from: string, label: string): Period => ({ from, to: today, label, current: true });
  const then = (from: string, to: string, label: string): Period => ({ from, to, label, current: false });
  switch (w) {
    case "today": return now(today, "today");
    case "yesterday": return then(addDays(today, -1), addDays(today, -1), "yesterday");
    case "this week": return now(monday, "this week");
    case "last week": return then(addDays(monday, -7), addDays(monday, -1), "last week");
    case "this month": return now(`${month}-01`, "this month");
    case "last month": return then(`${addMonths(month, -1)}-01`, lastDay(addMonths(month, -1)), "last month");
    case "this year": return now(`${year}-01-01`, "this year");
    case "last year": return then(`${year - 1}-01-01`, `${year - 1}-12-31`, "last year");
  }
  if (/30 days$/.test(w)) return now(addDays(today, -29), "in the last 30 days");
  if (/7 days$/.test(w)) return now(addDays(today, -6), "in the last seven days");
  // A weekday is the last one gone: time already spent, never next week's.
  let day = addDays(today, -1);
  while (weekday(day).toLowerCase() !== w.replace(/^last /, "")) day = addDays(day, -1);
  return then(day, day, `on ${weekday(day)}`);
}

/** The subject, skill or activity named in a phrase, longest name first. */
function topicIn(t: string, activities: readonly Activity[]): [Topic | null, string] {
  const names = new Map<string, Topic>();
  // Only what is timed as a matter of course: workouts and stretches are logged, so the timer would undercount them.
  for (const a of activities) if (a.kind === "practice" || a.name === "Reading") names.set(a.name.toLowerCase(), { kind: "named", name: a.name });
  for (const [w, name] of Object.entries(SUBJECT_WORDS)) names.set(w, { kind: "named", name });
  for (const [w, skill] of Object.entries(SKILL_WORDS)) names.set(w, { kind: "skill", skill });
  names.set("past papers", { kind: "papers" }).set("past paper", { kind: "papers" }).set("papers", { kind: "papers" });
  const words = [...names.keys()].sort((a, b) => b.length - a.length);
  const [found, rest] = take(t, new RegExp(`\\b(?:${words.map(escape).join("|")})\\b`));
  return found ? [names.get(found)!, rest] : [null, t];
}

const VERBS: [RegExp, Topic][] = [
  [/\b(?:stud(?:y|ied|ying)|revis(?:e|ed|ing|ion))\b/g, { kind: "study" }],
  [/\bfocus(?:ed|sed|ing|sing)?\b/g, { kind: "focus" }],
  [/\bpracti[cs](?:e|ed|ing)\b/g, { kind: "practice" }],
  [/\bread(?:ing)?\b/g, { kind: "named", name: "Reading" }],
];
/** A topic that comes from the verb: "how long did I study". A named topic wins over it. */
function verbIn(t: string): [Topic | null, string] {
  let topic: Topic | null = null;
  for (const [re, v] of VERBS) {
    const rest = t.replace(re, " ");
    if (rest !== t) { topic ??= v; t = rest; }
  }
  return [topic, t.replace(/\s+/g, " ").trim()];
}

const FILLER = new Set("much long many hours minutes time of on did i ive have do done doing spend spent put into in for my work worked working altogether total so far just actually".split(" "));
const onlyFiller = (t: string) => t.split(" ").every((w) => !w || FILLER.has(w));

const clean = (said: string) => tidy(said).replace(/[?,]/g, " ").replace(/^(?:so|well|and|ok|okay) /, "").replace(/ (?:nexus|sir|mate)$/, "").replace(/\s+/g, " ").trim();

export function parseStudyQuestion(said: string, now: number, activities: readonly Activity[]): StudyQuestion | null {
  const t = clean(said);
  return skillQuestion(t) ?? timeQuestion(t, graphDay(now), activities);
}

function skillQuestion(t: string): StudyQuestion | null {
  if (/^(?:whats|what is) my (?:current |latest )?(?:chess )?rating(?: (?:on|in|at) chess)?$/.test(t)) return { ask: "rating" };
  if (/^(?:hows|how is|how are) my (?:skills|practice)(?: going| coming along| doing)?$/.test(t)) return { ask: "progress", skill: null };
  if (/^what (?:should|can) i practi[cs]e(?: next| now| today| tonight)?$/.test(t)) return { ask: "task", skill: null };
  const S = `(${Object.keys(SKILL_WORDS).join("|")})`;
  const asks: [ask: "progress" | "task" | "level", re: string][] = [
    ["progress", `(?:hows|how is) (?:my )?${S}(?: practice)?(?: going| coming along| doing)?`],
    ["progress", `how am i (?:doing|getting on) (?:at|with|on|in) (?:my )?${S}`],
    ["level", `what (?:level|step) am i (?:on |at )?(?:in|at|on|for|with) ${S}`],
    ["level", `(?:whats|what is) my ${S} (?:level|step)`],
    ["level", `what (?:level|step) is my ${S}(?: at| on)?`],
    ["task", `(?:whats|what is) next (?:in|for|on|with) (?:my )?${S}`],
    ["task", `(?:whats|what is) my next ${S} (?:task|step|test|drill|lesson)`],
    ["task", `what should i (?:practi[cs]e|do|work on)(?: next)? (?:in|for|on|at|with) (?:my )?${S}(?: next| today| now| tonight)?`],
  ];
  for (const [ask, re] of asks) {
    const m = new RegExp(`^${re}$`).exec(t);
    if (m) return { ask, skill: SKILL_WORDS[m[1]!]! };
  }
  return null;
}

function timeQuestion(t: string, today: string, activities: readonly Activity[]): StudyQuestion | null {
  if (/^how does this week compare(?: (?:to|with) last week)?$/.test(t)) return { ask: "compare", topic: { kind: "study" } };
  const more = /^(?:did|have|am) i (.*)\b(?:more|less)\b(.*?)(?: this week)? than last week$/.exec(t);
  if (more) {
    const [named, rest] = topicIn(`${more[1]} ${more[2]}`, activities);
    const [verb, left] = verbIn(rest);
    return onlyFiller(left) ? { ask: "compare", topic: named ?? verb ?? { kind: "study" } } : null;
  }

  const [words, bare] = take(t, PERIOD);
  const period = periodFrom(words ?? "this week", today);
  if (/^(?:where did (?:all )?my time go|what did i (?:study|revise|focus on|spend (?:the )?most(?: of my)? time on)(?: (?:the )?most)?|what have i (?:studied|revised|been studying|been revising|focused on|spent (?:the )?most(?: of my)? time on)(?: (?:the )?most)?)$/.test(bare)) return { ask: "split", period };

  if (!/^how (?:much|long|many hours|many minutes)\b/.test(bare)) return null;
  // "How much maths do I have today" asks about the plan, not the timer.
  if (/\bdo i\b/.test(bare)) return null;
  const asked = bare.replace(/^how /, "");
  const past = /\b(?:did i|have i|ive|i did|i have) (?:done|do|spen[dt]|put|work(?:ed)?|been)\b/.test(asked) && !(/\bspen[dt]\b/.test(asked) && !/\b(?:time|long|hours|minutes)\b/.test(asked));
  const [named, rest] = topicIn(asked, activities);
  const [verb, left] = verbIn(rest);
  if (!onlyFiller(left)) return null;
  const topic = named ?? verb;
  return topic ? { ask: "time", topic, period } : past ? { ask: "time", topic: { kind: "focus" }, period } : null;
}

/**
 * "And last week?", "what about chess?": the last question with one thing
 * changed. Null unless what follows is wholly a time or a topic.
 */
export function followUp(said: string, last: Asked, now: number, activities: readonly Activity[]): Asked | null {
  const t = tidy(said).replace(/[?,]/g, " ").replace(/\s+/g, " ").trim();
  const rest = t.replace(/^(?:(?:and|but|so) )?(?:(?:what|how) about )?/, "");
  if (!rest || rest === t || last.about !== "study") return null;
  const q = last.q;
  if (q.ask === "progress" || q.ask === "task" || q.ask === "level") {
    const skill = SKILL_WORDS[rest.replace(/^my /, "")];
    return skill ? { about: "study", q: { ask: q.ask, skill } } : null;
  }
  if (q.ask === "rating") return null;
  const [words, bare] = take(rest, PERIOD);
  const [named, left] = topicIn(bare, activities);
  const [verb, end] = verbIn(left);
  if (!onlyFiller(end) || (!words && !named && !verb)) return null;
  const topic = named ?? verb;
  if (q.ask === "compare") return topic && !words ? { about: "study", q: { ask: "compare", topic } } : null;
  if (q.ask !== "time" && q.ask !== "split") return null;
  const period = words ? periodFrom(words, graphDay(now)) : q.period;
  if (q.ask === "split" && !topic) return { about: "study", q: { ask: "split", period } };
  return { about: "study", q: { ask: "time", topic: topic ?? (q.ask === "time" ? q.topic : { kind: "focus" }), period } };
}

/* ---------- the figures ---------- */

export interface StudyInput {
  now: number;
  /** Every session that was not discarded, running ones included. */
  sessions: readonly (TimedSession & { state: string; activityId: string | null; confirmed: boolean })[];
  activities: readonly Activity[];
  blocks: readonly BlockView[];
  skills: SkillData;
  tracks: readonly Track[];
}
export interface StudyFacts { now: number; today: string; pieces: Piece[]; rows: PracticeRow[]; skills: SkillData; tracks: readonly Track[] }

export function studyFacts(i: StudyInput): StudyFacts {
  return {
    now: i.now, today: graphDay(i.now), skills: i.skills, tracks: i.tracks,
    pieces: focusPieces({ now: i.now, activities: i.activities, blocks: i.blocks, sessions: i.sessions.map((s) => liveSession(s, i.now) ?? s) }),
    rows: practiceRows(i.sessions.filter((s) => s.state === "finished"), i.skills.about, i.activities),
  };
}

const isStudy = (p: Piece) => p.kind === "Revision" || p.kind === "Past papers";
function on(topic: Topic): (p: Piece) => boolean {
  switch (topic.kind) {
    case "study": return isStudy;
    case "focus": return (p) => p.focus;
    case "papers": return (p) => p.kind === "Past papers";
    case "practice": return (p) => p.kind === "Practice";
    case "skill": return (p) => skillNamed(p.subject) === topic.skill;
    case "named": return (p) => p.subject === topic.name;
  }
}
const topicName = (t: Topic) =>
  t.kind === "skill" ? SKILL_INFO[t.skill].name : t.kind === "named" ? spoken(t.name) : { study: "study", focus: "focus", papers: "past papers", practice: "practice" }[t.kind];

/* ---------- the answers ---------- */

const time = (ms: number) => (ms > 0 && ms < 60_000 ? "under a minute" : hoursInWords(ms));
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const dateWords = (day: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`)).replace(",", "");
const join = (...parts: (string | false | null)[]) => parts.filter(Boolean).join(" ");

function timeAnswer(topic: Topic, period: Period, f: StudyFacts): string {
  const inPeriod = between(f.pieces, period.from, period.to);
  const mine = inPeriod.filter(on(topic));
  const ms = totalMs(mine);
  const name = topicName(topic);
  // Unlabelled study could be the subject he asked about, so it is mentioned rather than left out.
  const unknown = topic.kind === "named" && topic.name in SPOKEN ? totalMs(inPeriod.filter((p) => p.subject === NO_SUBJECT)) : 0;
  const unlabelled = unknown > 0 && `${ms > 0 ? "Another" : "There's"} ${time(unknown)} has no subject set.`;
  if (ms <= 0) return join(`No ${name} on the timer ${period.label}${period.current ? " yet" : ""}, sir.`, unlabelled && unlabelled.replace("There's", "Though").replace(" has ", " of study has "));
  const further = topic.kind === "named" && topic.name === "AQA Maths" ? totalMs(inPeriod.filter((p) => p.subject === "Edexcel Further Maths")) : 0;
  const top = topic.kind === "study" || topic.kind === "focus" || topic.kind === "practice" ? shares(mine.filter((p) => p.subject !== NO_SUBJECT), "subject") : [];
  const practice = topic.kind === "study" ? totalMs(inPeriod.filter((p) => p.kind === "Practice")) : 0;
  return join(
    `${capital(time(ms))} of ${name} ${period.label}, sir.`,
    top.length > 1 && `Most of it was ${spoken(top[0]!.name)}, at ${time(top[0]!.ms)}.`,
    further > 0 && `Further Maths is another ${time(further)}.`,
    practice > 0 && `Practice adds ${time(practice)}.`,
    unlabelled,
  );
}

function splitAnswer(period: Period, f: StudyFacts): string {
  const all = shares(between(f.pieces, period.from, period.to).filter((p) => p.focus && p.to - p.from >= 60_000), "subject");
  if (!all.length) return `Nothing on the timer ${period.label}${period.current ? " yet" : ""}, sir.`;
  const named = all.slice(0, 4).map((s) => `${time(s.ms)} of ${spoken(s.name)}`);
  const rest = all.slice(4).reduce((n, s) => n + s.ms, 0);
  return `${capital(period.label)}: ${andList(rest ? [...named, `${time(rest)} of other things`] : named)}, sir.`;
}

/** This week so far against last week up to the same moment, so a Tuesday is never set against a whole week. */
function compareAnswer(topic: Topic, f: StudyFacts): string {
  const monday = mondayOf(f.today);
  const cut = londonInstant(addDays(f.today, -7), minuteOfDay(f.now)) + (minuteOfDay(f.now) < 240 ? 24 * 3_600_000 : 0);
  const mine = f.pieces.filter(on(topic));
  const now = totalMs(between(mine, monday, f.today));
  const then = totalMs(between(mine, addDays(monday, -7), addDays(f.today, -7)).flatMap((p) => (p.from < cut ? [{ ...p, to: Math.min(p.to, cut) }] : [])));
  const name = topicName(topic);
  if (now <= 0 && then <= 0) return `No ${name} on the timer by this point in either week, sir.`;
  return `${now > 0 ? capital(time(now)) : "No"}${now > 0 ? " of" : ""} ${name} so far this week, sir, against ${then > 0 ? time(then) : "none"} by this point last week.`;
}

const inSentence = (s: Skill) => (s === "speaking" ? "public speaking" : s);
const stop = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);

function skillLine(s: Skill, f: StudyFacts): string {
  const track = skillTrack(f.tracks, s);
  if (!track) return `no plan for ${inSentence(s)} yet`;
  const l = levelOf(track, f.today);
  if (l.complete) return `all ${count(l.of)} steps of ${inSentence(s)} passed`;
  return trackNow(track, f.today).state === "before" ? `${inSentence(s)} starting on ${dateWords(track.start)}` : `${inSentence(s)} on step ${l.level} of ${l.of}`;
}

function levelAnswer(s: Skill, f: StudyFacts, more: boolean): string {
  const track = skillTrack(f.tracks, s);
  const ms = weekMs(f.rows.filter((r) => r.skill === s), mondayOf(f.today));
  const practice = more && (ms > 0 ? `${capital(time(ms))} of practice this week.` : "No practice on the timer this week yet.");
  const rating = more && s === "chess" ? ratings(f)[0] : undefined;
  const chess = rating ? `Your latest rating is ${rating}.` : null;
  if (!track) return join(`There's no plan for ${inSentence(s)} yet, sir. You can set one up in Skills.`, ms > 0 && practice, chess);
  const l = levelOf(track, f.today);
  if (trackNow(track, f.today).state === "before") return join(`Your ${inSentence(s)} plan starts on ${dateWords(track.start)}, sir.`, ms > 0 && practice, chess);
  const where = l.complete ? `All ${count(l.of)} steps passed, sir. Quite the thing.` : `Step ${l.level} of ${l.of}, sir, with ${count(l.passed)} test${l.passed === 1 ? "" : "s"} passed.`;
  return join(where, practice, chess);
}

function taskAnswer(s: Skill, f: StudyFacts): string {
  const track = skillTrack(f.tracks, s);
  if (!track) return `There's no plan for ${inSentence(s)} yet, sir. You can set one up in Skills.`;
  const n = trackNow(track, f.today);
  switch (n.state) {
    case "before": return `Your ${inSentence(s)} plan starts on ${dateWords(track.start)}, sir. First up: ${stop(n.step.goal)}`;
    case "done": return `You've passed every step of ${inSentence(s)}, sir. Play for the pleasure of it.`;
    case "passed": return `You've passed step ${n.index + 1} of ${inSentence(s)} this week, sir. ${track.steps[n.index + 1] ? "The next one opens on Monday." : "That was the last one."}`;
    default: return `${capital(inSentence(s))}, ${n.state === "light" ? "a light week" : `step ${n.index + 1}`}: ${stop(n.step.goal)} ${splitTask(n.step.practice)[0]} The test: ${stop(n.step.test)}`;
  }
}

/** "1240 in Chess.com Rapid": the latest for each platform and time control, newest first. */
function ratings(f: StudyFacts): string[] {
  const latest = new Map<string, string>();
  for (const g of [...f.skills.games].reverse()) if (g.rating !== null && !latest.has(poolOf(g))) latest.set(poolOf(g), `${g.rating} in ${g.platform} ${g.control}`);
  return [...latest.values()];
}

export function answerStudyQuestion(q: StudyQuestion, f: StudyFacts): NexusPlan {
  const reply = (text: string): NexusPlan => ({ actions: [], reply: text });
  switch (q.ask) {
    case "time": return reply(timeAnswer(q.topic, q.period, f));
    case "split": return reply(splitAnswer(q.period, f));
    case "compare": return reply(compareAnswer(q.topic, f));
    case "level": case "progress":
      return reply(q.skill ? levelAnswer(q.skill, f, q.ask === "progress") : `${capital(andList(SKILLS.map((s) => skillLine(s, f))))}, sir.`);
    case "task": {
      if (q.skill) return reply(taskAnswer(q.skill, f));
      // The open step practised least this week.
      const week = (s: Skill) => weekMs(f.rows.filter((r) => r.skill === s), mondayOf(f.today));
      const open = SKILLS.filter((s) => { const t = skillTrack(f.tracks, s); return t && ["step", "light"].includes(trackNow(t, f.today).state); }).sort((a, b) => week(a) - week(b));
      return reply(open[0] ? taskAnswer(open[0], f) : "No skill has a step open just now, sir. A free choice, then.");
    }
    case "rating": {
      const all = ratings(f);
      return reply(all.length ? `${capital(andList(all.slice(0, 3)))}, sir.${f.skills.goal ? ` The goal is ${f.skills.goal}.` : ""}` : "No chess rating logged yet, sir.");
    }
  }
}

/* ---------- for the language layer ---------- */

/** Totals and plan steps for questions Core does not recognise. Numbers, names and the plan's own words only (context.ts checks the shape). */
export function studyContext(f: StudyFacts) {
  const monday = mondayOf(f.today);
  const focus = f.pieces.filter((p) => p.focus);
  const minutes = (from: string, to: string, name: string) => String(Math.round(totalMs(between(focus, from, to).filter((p) => p.subject === name)) / 60_000));
  const recent = shares(between(focus, addDays(monday, -28), f.today), "subject").slice(0, 12);
  const clip = (s: string) => s.slice(0, 120);
  return {
    study: recent.map(({ name }) => ({
      subject: clip(name), today: minutes(f.today, f.today, name), week: minutes(monday, f.today, name),
      lastWeek: minutes(addDays(monday, -7), addDays(monday, -1), name), fourWeeks: minutes(addDays(monday, -28), addDays(monday, -1), name),
    })),
    skills: SKILLS.flatMap((s) => {
      const track = skillTrack(f.tracks, s);
      if (!track) return [];
      const l = levelOf(track, f.today);
      const n = trackNow(track, f.today);
      return [{
        skill: SKILL_INFO[s].name, step: n.state === "before" ? `starts ${track.start}` : `${l.level} of ${l.of}, ${l.passed} passed`,
        goal: clip(n.step?.goal ?? ""), test: clip(n.step?.test ?? ""), rating: s === "chess" ? clip(ratings(f).slice(0, 3).join(", ")) : "",
      }];
    }),
  };
}
