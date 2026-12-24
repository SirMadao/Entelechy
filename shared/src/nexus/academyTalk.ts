/**
 * Academy by voice (D-098): changing the revision Sheet, sitting a past paper
 * and marking it question by question. Read on the device, never by the AI.
 */
import { subjectNamed } from "../chronos";
import type { TableRow } from "../academy/sheet-sync";
import { SUBJECTS } from "../academy/subjects";
import type { SatCondition } from "../records";
import { resolvePastDay } from "./actions";
import { DAY_WORDS, tidy, topicCandidates } from "./commands";

export type Mark = number | "skip" | "full";
export type SheetAsk =
  | { to: "difficulty"; level: number | null }
  | { to: "note"; text: string }
  | { to: "reviewed"; on: string };
export type AcademyAsk =
  /** `sure`: the Sheet, a note or a difficulty was named, so not finding the topic is worth saying. */
  | { ask: "sheet"; topic: string; subject: string | null; sure: boolean; change: SheetAsk }
  | { ask: "sit"; subject: string; component: string | null; series: string | null; condition: SatCondition; on: string; total: number | null }
  | { ask: "marks"; marks: { label: string; mark: Mark }[] };

const SUBJECT_IDS: Record<string, string> = { "AQA Maths": "aqa-7357", "Edexcel Further Maths": "edexcel-9fm0", "OCR Computer Science": "ocr-h446" };
const SUBJECT = "(further maths|further math|fm|maths|math|computer science|comp sci|cs|computing)";
const idOf = (name: string | undefined) => { const s = name ? subjectNamed(name) ?? subjectNamed(name.replace(/^comp sci|^computing/, "computer science").replace(/math$/, "maths")) : undefined; return s ? SUBJECT_IDS[s.subject]! : null; };

/** Takes ", in further maths" and "on the sheet" off a topic. */
function topicIn(words: string): { topic: string; subject: string | null; sheet: boolean } {
  let t = words.trim(), subject: string | null = null, sheet = false;
  for (let was = ""; was !== t; ) {
    was = t;
    t = t.replace(/ (?:in|on|to|from) (?:the |my )?(?:academy |revision |google )*(?:sheet|sheets|spreadsheet|academy)$/, () => { sheet = true; return ""; });
    const m = new RegExp(` (?:in|for|from) ${SUBJECT}$`).exec(t);
    if (m) { subject = idOf(m[1]); t = t.slice(0, m.index); }
    t = t.replace(/^(?:the topic |topic |the |my )/, "").replace(/ topic$/, "").trim();
  }
  return { topic: t, subject, sheet };
}

const LEVELS: [RegExp, number][] = [
  [/^(?:fully )?understood and memori[sz]ed$|^mastered$/, 1], [/^understood$/, 2], [/^needs? (?:more )?work$|^needing (?:more )?work$/, 3],
  [/^somewhat (?:have an idea|understood)$|^shaky$/, 4], [/^(?:not understood|didnt understand(?: a thing)?|dont understand|no idea)$/, 5],
];

function sheetAsk(said: string, t: string, now: number): AcademyAsk | null {
  const sheetFor = (words: string, change: SheetAsk, sure = true): AcademyAsk | null => {
    const { topic, subject, sheet } = topicIn(words);
    return topic.length < 2 ? null : { ask: "sheet", topic, subject, sure: sure || sheet, change };
  };
  // A note keeps Dan's own capitals and numbers, so its words are taken from what he said.
  const own = said.trim().replace(/^(?:(?:hey|ok|okay),? )?nexus,? /i, "").replace(/^(?:please|can you|could you) /i, "").replace(/[.!?]+$/, "");
  let m = /^(?:add|put|write|make|leave|save) (?:a |another )?(?:revision |sheet )?note (?:to|on|for|about|in|under|against) (.+?)(?:,? (?:saying|that says|which says|to say)|[:,]) (.+)$/i.exec(own);
  if (m) return sheetFor(tidy(m[1]!), { to: "note", text: m[2]!.trim() });
  m = /^(?:add|put|write) (.+?) (?:in|to|on|into) (?:the |my )?notes? (?:for|of|on|about|under) (.+)$/i.exec(own);
  if (m) return sheetFor(tidy(m[2]!), { to: "note", text: m[1]!.trim() });

  m = /^(?:clear|remove|take off) (?:the )?(?:difficulty|rating) (?:of|for|on|from) (.+)$/.exec(t);
  if (m) return sheetFor(m[1]!, { to: "difficulty", level: null });
  if (/\bdifficulty\b|^(?:re)?rate\b/.test(t)) {
    m = /^(?:set|change|make|put|update) (?:the )?difficulty (?:of|for|on) (.+?) (?:to|as|at) (?:a |level )?([1-5])$/.exec(t)
      ?? /^(?:re)?rate (.+?) (?:as |at |to )?(?:a |an )?(?:difficulty (?:of )?)?([1-5])(?: out of 5| for difficulty| difficulty)?$/.exec(t)
      ?? /^(?:(?:set|change|make|put|mark|give) )?(.+?) (?:is |to |as |at )?(?:a |an )?difficulty (?:of |to |level )?([1-5])$/.exec(t)
      ?? /^(?:set|change|make|put|mark|give) (.+?) (?:to|as|at|a) (?:a )?([1-5]) (?:for|in|on) difficulty$/.exec(t);
    if (m) return sheetFor(m[1]!, { to: "difficulty", level: Number(m[2]) });
  }
  m = /^(?:mark|rate|set|put) (.+?) (?:as|to) (.+)$/.exec(t);
  const words = m && topicIn(m[2]!).topic;
  const level = words && LEVELS.find(([re]) => re.test(words));
  if (m && level) return sheetFor(m[1]! + (/ (?:in|on) (?:the |my )?(?:sheet|academy)$/.test(m[2]!) ? " in the sheet" : ""), { to: "difficulty", level: level[1] });

  // Without the Sheet's name this is a revision tick, which Academy writes to the Sheet itself.
  m = /^(?:i )?(?:revised|reviewed|review|tick(?: off)?|mark(?: off)?|update|did|add a review (?:to|for)) (.+?)$/.exec(t);
  if (m && /\b(?:sheet|sheets|spreadsheet)\b/.test(t)) {
    const day = DAY_WORDS.exec(m[1]!)?.[0];
    const topic = m[1]!.replace(DAY_WORDS, " ").replace(/ (?:as )?(?:reviewed|revised|done)\b/, "").replace(/\s+/g, " ").trim();
    return sheetFor(topic, { to: "reviewed", on: resolvePastDay(day?.replace(/^this .*/, "today"), now) ?? resolvePastDay("today", now)! });
  }
  return null;
}

/** The Sheet's rows a topic's words mean: the one of exactly that name, else those holding every word, else the topic search's best. */
export function findRows(topic: string, subject: string | null, rows: readonly TableRow[]): TableRow[] {
  const norm = (s: string) => tidy(s.replace(/[’']/g, "")).replace(/[^\p{L}\p{N}. ]+/gu, " ").replace(/\s+/g, " ").trim();
  const small = new Set(["the", "of", "and", "a", "an", "in", "to", "by", "for"]);
  const want = norm(topic), mine = rows.filter((r) => !subject || r.subject === subject);
  const exact = mine.filter((r) => norm(r.title) === want || norm(r.ref) === want.replace(/ /g, ""));
  if (exact.length) return exact;
  const words = want.split(" ").filter((w) => !small.has(w));
  const stem = (w: string) => w.replace(/(?:ies|es|s)$/, "");
  const held = words.length ? mine.filter((r) => { const has = norm(r.title).split(" ").map(stem); return words.every((w) => has.includes(stem(w))); }) : [];
  if (held.length) return held;
  const hint = SUBJECTS.find((s) => s.id === subject)?.name.replace(/^(?:AQA|OCR|Edexcel) /, "").toLowerCase() ?? "";
  return topicCandidates(topic, hint).flatMap((c) => mine.filter((r) => r.subject === c.subject.id && r.ref === c.code));
}

const MONTHS = "january|february|march|april|may|june|july|august|september|october|november|december|autumn|summer";
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);

function sit(t: string, now: number): AcademyAsk | null {
  const verb = /^(?:i )?(?:(?:just |have |ive )*(?:did|done|sat|finished|completed)|log|add|record|start|do|sit|mark|begin|put in|enter) (?:(?:a|an|the|my|this|new|another) )*/.exec(t);
  if (!verb || !/\b(?:paper|papers|core pure|further mechanics|cp ?\d|fm ?\d|p ?\d)\b/.test(t) || /\b(?:timer|minutes?|hours?|list|to do)\b|\bat \d/.test(t)) return null;
  let rest = ` ${t.slice(verb[0].length)} `;
  const take = (re: RegExp) => { const m = re.exec(rest); if (m) rest = rest.replace(m[0], " "); return m; };
  const condition: SatCondition = take(/ (?:untimed|not timed|without a timer|open book) /) ? "untimed" : take(/ with (?:some )?help /) ? "help" : (take(/ (?:timed|in exam conditions|under exam conditions) /), "timed");
  const score = take(/ (?:i )?(?:got |scored |with |and got )?(\d{1,3}) (?:out of|\/|over) (\d{2,3})(?: marks)? /) ?? take(/ (?:i )?(?:got|scored) (\d{1,3})(?: marks)? /);
  const day = take(new RegExp(` ${DAY_WORDS.source.replace(/\\b/g, "")} `));
  const season = take(new RegExp(` (?:from |for |in )?(${MONTHS})(?: (20 ?[0-9][0-9]|20 1?[0-9]))? `)), year = season?.[2] ?? take(/ (?:from |for |in )?(?:the )?(20 ?\d\d|20 \d) /)?.[1];
  const sample = take(/ (?:specimen|sample|practice set \d|mock) /)?.[0].trim();
  const named = take(new RegExp(` (?:aqa |ocr |edexcel )?${SUBJECT}(?= )`));
  let id = named?.[1] === "fm" && /^ ?\d/.test(rest.slice(1)) ? null : idOf(named?.[1]);
  const cp = take(/ (?:core pure|cp) ?(?:paper )?([12]) /), fm = cp ? null : take(/ (?:further mechanics|fm) ?(?:paper )?([12]) /);
  const n = cp || fm ? null : take(/ (?:past |exam )?(?:paper |p ?)([1-4]) /);
  if (cp || fm) id = "edexcel-9fm0";
  if (!id) return null;
  const component = cp ? `CP${cp[1]}` : fm ? `FM${fm[1]}` : n ? (id === "edexcel-9fm0" ? ["", "CP1", "CP2", "FM1", "FM2"][Number(n[1])]! : `P${n[1]}`) : null;
  // Anything left over that isn't filler means this was about something else.
  if (rest.replace(/ (?:past|exam|paper|papers|a|the|level|and|for|on|in|from|as|series|academy|to|of|it|was|i) (?=)/g, "  ").replace(/\b(?:past|exam|paper|papers|a|the|level|and|for|on|in|from|as|series|academy|to|of|it|was|i)\b/g, " ").trim()) return null;
  const y = year?.replace(/ /g, "").replace(/^20(\d)$/, "200$1");
  return {
    ask: "sit", subject: id, component: component && SUBJECTS.find((s) => s.id === id)?.components[component] ? component : null,
    series: y ? `${capital(sample ?? season?.[1] ?? "june")} ${y}` : null, condition, on: resolvePastDay(day?.[0].trim().replace(/^this .*/, "today"), now) ?? resolvePastDay("today", now)!,
    total: score ? Number(score[1]) : null,
  };
}

const VALUE = "(\\d{1,2}|full marks|full|all of (?:it|them)|zero|0|none|nothing|no marks|skip(?:ped)?|missed(?: it)?|didnt do it)";
const LABEL = "(\\d{1,2}) ?((?:[a-h]|i{1,3}|iv|v|vi{0,3})?(?: ?(?:i{1,3}|iv|v|vi{0,3}))?)";
const valueOf = (v: string): Mark => (/^\d/.test(v) ? Number(v) : /^(?:full|all)/.test(v) ? "full" : /^(?:skip|missed|didnt)/.test(v) ? "skip" : 0);

/** "question 3a 4 marks, 3b 2 out of 5, skip question 4". `going`: a paper is being marked, so "question" can be left out. */
function marks(t: string, going: boolean): AcademyAsk | null {
  let rest = t.replace(/^(?:(?:and|then|ok|okay|i got|for|on|add|put|mark|log|its) )+/, "");
  if (!/^(?:q|question|questions|number|part|skip)\b/.test(rest) && !(going && /^\d/.test(rest))) return null;
  const out: { label: string; mark: Mark }[] = [];
  const skip = new RegExp(`^skip (?:q ?|questions? |number |part )?${LABEL}(?= |$)`);
  const one = new RegExp(`^(?:q ?|questions? |number |part )?${LABEL}(?: (?:is|was|i got|got|gets|for|equals|a|scored))* ${VALUE}(?: (?:marks?)?(?: ?out of \\d{1,2})?(?: marks?)?)?(?= |$)`);
  while (rest) {
    const s = skip.exec(rest), m = s ?? one.exec(rest);
    if (!m) return null;
    out.push({ label: `${m[1]}${m[2]!.replace(/ /g, "")}`, mark: s ? "skip" : valueOf(m[3]!) });
    rest = rest.slice(m[0].length).replace(/^(?: (?:and|then|marks?|out of \d+|also|next))* ?/, "").trim();
  }
  return out.length ? { ask: "marks", marks: out } : null;
}

export function parseAcademy(said: string, now: number, going = false): AcademyAsk | null {
  const t = tidy(said).replace(/,/g, " ").replace(/\s+/g, " ").trim();
  return marks(t, going) ?? sheetAsk(said, t, now) ?? sit(t, now);
}
