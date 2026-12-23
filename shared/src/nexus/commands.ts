/**
 * Nexus Core's own understanding of short commands (R5's first layer): free,
 * private and offline. It knows the handful of phrasings Dan is most likely
 * to say. Anything else goes to the language layer if it is on and under the
 * cap; if it is not, Core says what it can understand instead.
 *
 * Core never guesses: a phrase it is unsure of returns null rather than a
 * wrong record. Everything it proposes still waits for Dan's confirmation.
 */
import { BLOCK_SUBJECTS, londonInstant, SUBJECT_ACTIVITIES } from "../chronos";
import { dayKey } from "../day";
import { searchTopics } from "../academy/search";
import { SUBJECTS, type SubjectSpec } from "../academy/subjects";
import type { Exercise, StretchKind } from "../athlete";
import { sayProposal } from "./talk";
import { checkAction, exerciseName, findActivity, loggedAt, quoteAction, resolveClock, resolveDay, resolvePastDay, type NexusAction, type NexusWorld } from "./actions";

/** What Nexus proposes in answer to one thing Dan said. */
export interface NexusPlan {
  /** Actions to confirm (all at once, or one by one). */
  actions: NexusAction[];
  /** When Nexus could not tell which of several Dan meant: pick one. */
  choose?: NexusAction[];
  /** What Nexus says back (and speaks, if voice is on). */
  reply: string;
  /** Dan has finished: do not listen for a follow-up. */
  end?: boolean;
  /** Names Nexus has just offered, so "the first one" can be understood. */
  which?: string[];
}

export const DAY_WORDS = /\b(today|tonight|tomorrow|yesterday|this (?:morning|evening)|(?:on |next )?(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/;

function dayIn(text: string, now: number, past = false): string {
  const m = DAY_WORDS.exec(text);
  return (m && (past ? resolvePastDay : resolveDay)(m[1], now)) ?? dayKey(now);
}

/** Tidies what speech recognition hands over: case, filler words and number words. */
export function tidy(said: string): string {
  const NUMBERS: Record<string, string> = {
    thirteen: "13", fourteen: "14", sixteen: "16", seventeen: "17", eighteen: "18", nineteen: "19", seventy: "70", eighty: "80", ninety: "90",
    one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
    eleven: "11", twelve: "12", fifteen: "15", twenty: "20", thirty: "30", forty: "40", fifty: "50", sixty: "60", hundred: "100",
  };
  return said
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[.!?]+$/g, "")
    .replace(/^(hey |ok |okay )?nexus[,:]?\s*/, "")
    .replace(/\b(please|can you|could you|i want to|i'd like to|id like to)\b/g, " ")
    .replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[- ](one|two|three|four|five|six|seven|eight|nine)\b/g, (_, a: string, b: string) => String(Number(NUMBERS[a]) + Number(NUMBERS[b])))
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)\b/g, (w) => NUMBERS[w]!)
    // Clock times as they are said or written down: "4 p.m.", "half past four", "quarter to five", "four o'clock".
    .replace(/(\d) ?([ap])\.? ?m\b\.?/g, "$1$2m")
    .replace(/\bhalf past (\d{1,2})\b/g, "$1:30")
    .replace(/\b(?:a )?quarter past (\d{1,2})\b/g, "$1:15")
    .replace(/\b(?:a )?quarter to (\d{1,2})\b/g, (_, h: string) => `${Number(h) === 1 ? 12 : Number(h) - 1}:45`)
    .replace(/\b(\d{1,2}) o ?clock\b/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** Understands a short command, or returns null so the language layer (or a hint) can take it. */
export function parseCommand(said: string, world: NexusWorld): NexusPlan | null {
  const text = tidy(said);
  if (!text) return null;
  return quote(said, world) ?? stretch(text, world) ?? block(text, world) ?? revision(text, world) ?? workout(text, world);
}

/** Says what Core understands, for when the language layer is off, offline or over the cap. */
export const CORE_HINT =
  'Without the language layer I can still take short commands, sir: "log 3 sets of 15 push-ups", "morning stretch done", "put revision at 4pm tomorrow", "add milk to my list" or "start maths for 45 minutes".';

/* ---------- quotes for Athena ---------- */

const SAVE_QUOTE = /^\s*(?:(?:hey|okay|ok|yoo?|please)[,\s]+)*(?:nexus[,:]?\s+)?(?:(?:please|can you|could you)\s+)*(?:save|add|keep|remember)\s+(?:(?:this|that|the|a|my|new)\s+)*quote\b(?:\s+to\s+athena\b)?[\s:,.–—-]*/i;
/** " by Marcus Aurelius" or " — Marcus Aurelius" at the end. After "by", only words written as a name count, so "dyed by the thoughts" stays whole. */
const SAID_BY = /^([\s\S]+?)[,.\s]*(?:\s[–—-]\s*(\S[^–—\n]{0,80})|\s(?:by|from)\s+(\p{Lu}[\p{L}'’.-]*(?:\s+(?:(?:of|the|de|van|von|da|and)\s+)*\p{Lu}[\p{L}'’.-]*){0,5}))[.\s]*$/u;
const unquote = (s: string) => s.trim().replace(/^["“'‘]+|["”'’]+$/g, "").trim();

/** Works on Dan's exact words, not the tidied ones: a quote keeps its capitals and numbers. */
function quote(said: string, world: NexusWorld): NexusPlan | null {
  const m = SAVE_QUOTE.exec(said);
  if (!m) return null;
  const rest = said.slice(m[0].length).trim();
  if (!rest) return { actions: [], reply: 'Say it in one go, sir: "save this quote", then the words, then who said it.' };
  const by = SAID_BY.exec(rest);
  return one(quoteAction(unquote(by?.[1] ?? rest), by ? (by[2] ?? by[3])! : ""), world, "The quote is ready to confirm, sir. It will go to Athena.");
}

/* ---------- stretches ---------- */

function stretch(text: string, world: NexusWorld): NexusPlan | null {
  const m = /\b(morning|night|evening|bedtime)\s+stretch(?:es|ing)?\b/.exec(text);
  if (!m || /\b(plan|put|schedule|book|add .* at)\b/.test(text)) return null;
  const kind: StretchKind = m[1] === "morning" ? "morning" : "night";
  const at = loggedAt(dayIn(text, world.now, true), null, world.now);
  return one({ type: "stretch", body: { kind, at } }, world, `${kind === "morning" ? "Morning" : "Night"} stretch, ready to confirm, sir.`);
}

/* ---------- Chronos blocks ---------- */

const SUBJECT_WORDS: [RegExp, (typeof BLOCK_SUBJECTS)[number], string][] = [
  [/\b(further maths|further|fm|core pure|further mechanics)\b/, "Edexcel Further Maths", "edexcel-9fm0"],
  [/\b(computer science|comp sci|cs|computing)\b/, "OCR Computer Science", "ocr-h446"],
  [/\b(maths|math|aqa)\b/, "AQA Maths", "aqa-7357"],
];

function blockSubject(text: string): (typeof BLOCK_SUBJECTS)[number] | null {
  return SUBJECT_WORDS.find(([re]) => re.test(text))?.[1] ?? null;
}

/** A time said without am or pm that most likely means the afternoon: "4", "half past 4"; but 6:30 may be a morning workout. */
export const afternoon = (clock: string, minute: number) => !/am|pm|^\s*0/.test(clock) && minute < (/[:.]/.test(clock) ? 6 : 7) * 60;

function block(text: string, world: NexusWorld): NexusPlan | null {
  const m = /^(?:put|plan|schedule|book|add|block out|block)\s+(?:in\s+)?(?:a |an |some |my )?(.+?)\s+(?:at|from|for)\s+(.+)$/.exec(text);
  if (!m) return null;
  const what = m[1]!.replace(DAY_WORDS, "").replace(/\b(session|block)\b/g, "").trim();
  const rest = `${m[2]}`;
  const subjectLabel = blockSubject(what);
  const words = what.replace(/\b(further maths|computer science|comp sci|maths|math|aqa|fm|cs|computing|edexcel|ocr)\b/g, "").trim() || (subjectLabel ? "revision" : "");
  // Without a Revision activity, "maths" plans Maths itself.
  const act = findActivity(words, world.activities) ?? (words === "revision" ? SUBJECT_ACTIVITIES.find((a) => a.subject === subjectLabel) : undefined);
  if (!act) return null;

  // "4pm", "4 to 5pm", "16:00-17:30", optional "for 90 minutes".
  const range = /(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)\s*(?:-|to|until|till)\s*(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)/.exec(rest);
  const single = /(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)/.exec(rest);
  const lengthM = /for (\d{1,3})\s*(min|mins|minutes|hour|hours|hr|hrs|h)\b/.exec(rest);
  let start: number | null;
  let end: number | null;
  if (range) {
    end = resolveClock(range[2]);
    // "4 to 5pm": the first time takes the second's am/pm.
    const ap = /(am|pm)\s*$/.exec(range[2]!)?.[1];
    start = resolveClock(/(am|pm)/.test(range[1]!) || !ap ? range[1] : `${range[1]}${ap}`);
  } else {
    start = single ? resolveClock(single[1]) : null;
    const len = lengthM ? Number(lengthM[1]) * (/^h/.test(lengthM[2]!) ? 60 : 1) : act.defaultMin;
    end = start !== null ? start + len : null;
  }
  // A bare "at 4" for something in the afternoon or evening most likely means 16:00.
  if (start !== null && single && afternoon(range ? range[1]! : single[1]!, start)) {
    start += 12 * 60;
    if (end !== null && !range) end += 12 * 60;
    else if (end !== null && end <= start) end += 12 * 60;
  }
  if (start === null || end === null || end <= start || end > 24 * 60) return null;
  const day = dayIn(text, world.now);
  const subjectFor = act.subject ? act.subject : act.kind === "revision" || act.kind === "paper" ? subjectLabel : null;
  const action: NexusAction = { type: "block", body: { activityId: act.id, subject: subjectFor, start: londonInstant(day, start), end: londonInstant(day, end) } };
  return one(action, world, sayProposal(action, world));
}

/* ---------- revision ticks ---------- */

/** Topics matching Dan's words, best per subject; `hint` narrows to subjects he named. */
export function topicCandidates(query: string, hint = ""): { subject: SubjectSpec; code: string; title: string }[] {
  const only = SUBJECT_WORDS.find(([re]) => re.test(hint))?.[2];
  const out: { subject: SubjectSpec; code: string; title: string }[] = [];
  for (const spec of SUBJECTS) {
    if (only && spec.id !== only) continue;
    const seen = new Map<string, { code: string; title: string; rank: number }>();
    for (const component of Object.keys(spec.components)) {
      searchTopics(spec, component, query, 3).forEach((t, rank) => {
        const prev = seen.get(t.code);
        if (!prev || rank < prev.rank) seen.set(t.code, { ...t, rank });
      });
    }
    const best = [...seen.values()].sort((a, b) => a.rank - b.rank)[0];
    if (best) out.push({ subject: spec, code: best.code, title: best.title });
  }
  return out;
}

function revision(text: string, world: NexusWorld): NexusPlan | null {
  const m = /^(?:i\s+)?(?:revised|reviewed|went over|tick(?: off)?|mark)\s+(.+?)(?:\s+as revised)?$/.exec(text);
  if (!m) return null;
  let q = m[1]!.replace(DAY_WORDS, "").trim();
  const hintM = /\s+(?:for|in)\s+(further maths|maths|math|computer science|comp sci|cs|fm)$/.exec(q);
  const hint = hintM?.[1] ?? "";
  if (hintM) q = q.slice(0, hintM.index).trim();
  if (q.length < 2) return null;
  const on = dayIn(text, world.now, true);
  const found = topicCandidates(q, hint);
  if (found.length === 0) return { actions: [], reply: `I can't find a topic called "${q}", sir. A few words from its title, or its code, should do it.` };
  const acts: NexusAction[] = found.map((f) => ({ type: "revision", body: { subject: f.subject.id, topic: f.code, on } }));
  if (acts.length === 1) return one(acts[0]!, world, "Revision tick ready to confirm, sir.");
  return { actions: [], choose: acts, reply: `Which one, sir: ${found.map((f) => f.subject.name.replace(/^(?:AQA|OCR|Edexcel) /, "")).join(", or ")}?` };
}

/* ---------- workouts ---------- */

function workout(text: string, world: NexusWorld): NexusPlan | null {
  const body = text.replace(/^(?:log|logged|did|done|i did|ive done|just did|record|add)\s+/, "");
  if (body === text && !/^\d/.test(text)) return null;
  const clean = body.replace(DAY_WORDS, "").replace(/\b(workout|for my workout)\b/g, "").trim();
  const exercises: Exercise[] = [];
  for (const piece of clean.split(/\s*(?:,|\band then\b|\band\b|\bplus\b)\s*/).filter(Boolean)) {
    const ex = exercise(piece, world.exercises);
    if (!ex) return null;
    exercises.push(ex);
  }
  if (exercises.length === 0) return null;
  const at = loggedAt(dayIn(text, world.now, true), null, world.now);
  const action: NexusAction = { type: "workout", body: { at, title: "", exercises } };
  return one(action, world, sayProposal(action, world));
}

const KG = /\s*(?:@|at|with)\s*(\d{1,3}(?:\.\d+)?)\s*(?:kg|kilos?)\b/;

/** "3 sets of 15 push-ups", "3x15 squats @ 20kg", "20 sit-ups", "plank for 60 seconds", "3 sets of 45 second planks". */
function exercise(piece: string, known: readonly string[]): Exercise | null {
  const kgM = KG.exec(piece);
  const kg = kgM ? Number(kgM[1]) : undefined;
  const p = piece.replace(KG, "").trim();
  const withKg = (reps: number, seconds?: number) => ({ reps, ...(kg !== undefined ? { kg } : {}), ...(seconds ? { seconds } : {}) });

  let m = /^(\d{1,2})\s*(?:sets? of|x|×|lots of)\s*(\d{1,3})\s*(?:second|sec|s)\s+(.+)$/.exec(p);
  if (m) return { name: exerciseName(singular(m[3]!), known), sets: Array.from({ length: Number(m[1]) }, () => withKg(0, Number(m![2]))) };
  m = /^(\d{1,2})\s*(?:sets? of|x|×|lots of)\s*(\d{1,4})\s*(?:reps? (?:of )?)?(.+)$/.exec(p);
  if (m) return { name: exerciseName(m[3]!, known), sets: Array.from({ length: Number(m[1]) }, () => withKg(Number(m![2]))) };
  m = /^(\d{1,4})\s*(?:second|sec)\s+(.+)$/.exec(p);
  if (m) return { name: exerciseName(singular(m[2]!), known), sets: [withKg(0, Number(m[1]))] };
  m = /^(.+?)\s+(?:for\s+)?(\d{1,4})\s*(?:seconds|second|secs|sec|s)$/.exec(p);
  if (m) return { name: exerciseName(m[1]!, known), sets: [withKg(0, Number(m[2]))] };
  m = /^(\d{1,4})\s*(?:reps? (?:of )?)?(.+)$/.exec(p);
  if (m && !/\b(min|mins|minutes|hours?)\b/.test(m[2]!)) return { name: exerciseName(m[2]!, known), sets: [withKg(Number(m[1]))] };
  return null;
}

const singular = (s: string) => s.trim().replace(/s$/, "");

/* ---------- shared ---------- */

function one(action: NexusAction, world: NexusWorld, reply: string): NexusPlan | null {
  return checkAction(action, world.now).ok ? { actions: [action], reply } : null;
}
