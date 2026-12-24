/**
 * Following a conversation without any AI (D-094): short replies that only
 * make sense after what was said before. "Make it four sets", "the first
 * one", "and eggs", "okay, what's next then". Like the rest of Core, each is
 * null unless the whole phrase is understood.
 */
import { londonInstant, minuteOfDay, subjectNamed } from "../chronos";
import { dayKey } from "../day";
import { checkAction, loggedAt, resolveClock, resolveDay, resolvePastDay, type NexusAction, type NexusWorld } from "./actions";
import { andList, count, spokenTime, weekday } from "./briefing";
import { afternoon, DAY_WORDS, tidy, type NexusPlan } from "./commands";

/** The same words without the "and", "okay so" or "then" people talk with; null if there were none. */
export function bare(said: string): string | null {
  const s = said.trim();
  const out = s.replace(/^(?:(?:and|so|also|okay|ok|right|alright|well|then|oh|um|uh|er|erm|yeah|yes|no),? +)+/i, "").replace(/(?:,? (?:then|instead|as well|too|please))+([.!?]*)$/i, "$1");
  return out && out !== s ? out : null;
}

/* ---------- saying a proposal back ---------- */

const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** "tomorrow", "on Friday"; nothing for today. */
export function dayWords(at: number, now: number): string {
  const days = Math.round((londonInstant(dayKey(at), 12 * 60) - londonInstant(dayKey(now), 12 * 60)) / 86_400_000);
  return days === 0 ? "" : days === 1 ? "tomorrow" : days === -1 ? "yesterday" : `on ${weekday(dayKey(at))}`;
}

/** What is about to be saved, as a person would say it, so a misheard number is caught by ear. */
export function sayProposal(action: NexusAction, world: Pick<NexusWorld, "now" | "activities">): string {
  const ready = (what: string) => `${capital(what)}, ready to confirm, sir.`;
  const spaced = (...parts: string[]) => parts.filter(Boolean).join(" ");
  switch (action.type) {
    case "workout": {
      const { exercises, at } = action.body;
      const names = exercises.map((e) => e.name.toLowerCase());
      const [e] = exercises;
      const [first] = e?.sets ?? [];
      const same = e?.sets.every((s) => s.reps === first?.reps && s.kg === first?.kg && s.seconds === first?.seconds);
      if (exercises.length !== 1 || !first || !same) return ready(spaced(andList(names), dayWords(at, world.now)));
      const amount = first.seconds ? `${first.seconds} seconds of` : `${first.reps}`;
      const sets = e!.sets.length === 1 ? "" : `${count(e!.sets.length)} sets of`;
      return ready(spaced(sets, amount, names[0]!, first.kg ? `at ${first.kg} kilos` : "", dayWords(at, world.now)));
    }
    case "block": {
      const { activityId, subject, start, end } = action.body;
      const name = world.activities.find((a) => a.id === activityId)?.name ?? "The block";
      const what = subject && subject !== name ? `${subject} ${name.toLowerCase()}` : name;
      return ready(spaced(what, dayWords(start, world.now) || "today", `from ${spokenTime(start)} to ${spokenTime(end)}`));
    }
    default: return "Ready to confirm, sir.";
  }
}

/* ---------- changing a proposal ---------- */

const CHANGES = /^(?:(?:no|nope|actually|sorry|wait|oops|i mean|i meant|that was|it was|its|(?:that |it )?should (?:be|have been)|make (?:it|that|them)|change (?:it|that)(?: to)?|move (?:it|that)(?: to)?|put (?:it|that)(?: on| at)?|just|rather)\b[ ,]*)+/;
const plain = (said: string) => tidy(said).replace(/,/g, " ").replace(/\s+/g, " ").replace(/ (?:instead|then|actually|sorry|sir|nexus)$/, "").trim();

/** Whether this sounds like a change to what was just proposed, rather than something new. */
export const isChange = (said: string) => CHANGES.test(plain(said)) || /\binstead$/.test(tidy(said));

/** The proposal still waiting, with Dan's change made to it: sets, reps, weight, time, length or day. */
export function amend(said: string, pending: readonly NexusAction[], world: NexusWorld): NexusPlan | null {
  const old = pending[0];
  if (pending.length !== 1 || !old) return null;
  let rest = ` ${plain(said).replace(CHANGES, "")} `;
  let changed = false;
  const find = (pattern: RegExp): RegExpExecArray | null => {
    const m = pattern.exec(rest);
    if (m) { rest = rest.replace(m[0], " "); changed = true; }
    return m;
  };
  const dayWord = find(DAY_WORDS)?.[1];
  let action: NexusAction;
  switch (old.type) {
    case "workout": {
      if (old.body.exercises.length !== 1) return null;
      const e = old.body.exercises[0]!;
      const first = e.sets[0];
      if (!first || e.sets.some((s) => s.reps !== first.reps || s.kg !== first.kg || s.seconds !== first.seconds)) return null;
      const both = find(/ (\d{1,2}) ?(?:sets? of|x|×) ?(\d{1,3})(?: reps?)?(?= )/);
      const kg = find(/ (?:at |with )?(\d{1,3}(?:\.\d+)?) ?(?:kg|kilos?)(?= )/);
      const seconds = find(/ (?:for )?(\d{1,4}) ?(?:seconds?|secs?)(?: each)?(?= )/);
      const sets = both ?? find(/ (\d{1,2}) sets?(?= )/);
      const reps = both ? both[2] : (find(/ (\d{1,4}) reps?(?: each)?(?= )/) ?? find(/ sets? of (\d{1,4})(?= )/))?.[1];
      const set = {
        ...first,
        ...(seconds ? { reps: 0, seconds: Number(seconds[1]) } : reps ? first.seconds ? { seconds: Number(reps) } : { reps: Number(reps) } : {}),
        ...(kg ? { kg: Number(kg[1]) } : {}),
      };
      const n = sets ? Number(sets[1]) : e.sets.length;
      if (n < 1) return null;
      action = { type: "workout", body: { ...old.body, exercises: [{ ...e, sets: Array.from({ length: n }, () => ({ ...set })) }] } };
      break;
    }
    case "block": {
      let start = minuteOfDay(old.body.start);
      let length = Math.round((old.body.end - old.body.start) / 60_000);
      const day = dayWord ? resolveDay(dayWord, world.now) : dayKey(old.body.start);
      const half = find(/ (?:for )?(?:half an? hour|an? half hour)(?= )/);
      const long = half ? null : find(/ (?:for )?(an?|\d{1,3}) ?(hours?|hrs?|minutes?|mins?)( and a half)?(?= )/);
      const until = find(/ (?:until|till|to end at) (\d{1,2}(?:[:.]\d{2})? ?(?:am|pm)?)(?= )/);
      const from = find(/ (?:at |from |to )?(\d{1,2}(?:[:.]\d{2})? ?(?:am|pm)?)(?= )/);
      // As in a new block, a bare "5" is the afternoon.
      const clock = (t: string) => { const c = resolveClock(t); return c !== null && afternoon(t, c) ? c + 12 * 60 : c; };
      if (from) { const c = clock(from[1]!); if (c === null) return null; start = c; }
      if (half) length = 30;
      if (long) length = (/^an?$/.test(long[1]!) ? 1 : Number(long[1])) * (/^h/.test(long[2]!) ? 60 : 1) + (long[3] ? 30 : 0);
      if (until) { let c = clock(until[1]!); if (c !== null && c <= start && !/am|pm/.test(until[1]!)) c += 12 * 60; if (c === null || c <= start) return null; length = c - start; }
      if (!day || start + length > 24 * 60) return null;
      action = { type: "block", body: { ...old.body, start: londonInstant(day, start), end: londonInstant(day, start + length) } };
      break;
    }
    case "revision": action = old; break;
    case "stretch": action = old; break;
    case "match": action = old; break;
    case "result": action = old; break;
    default: return null;
  }
  if (!changed || !rest.split(" ").every((w) => !w || ["at", "on", "of", "for", "to", "and", "with", "from", "each", "it", "not"].includes(w))) return null;
  if (dayWord && action.type !== "block") {
    const day = resolvePastDay(dayWord, world.now);
    if (!day || day > dayKey(world.now)) return null;
    action = action.type === "revision" ? { ...action, body: { ...action.body, on: day } }
      : { ...action, body: { ...action.body, at: loggedAt(day, null, world.now) } } as NexusAction;
  }
  if (!checkAction(action, world.now).ok) return null;
  const reply = sayProposal(action, world);
  return { actions: [action], reply: reply.startsWith("Ready") && dayWord ? `Changed to ${dayWord.replace(/^on /, "").replace(/\b(?=(?:mon|tues|wednes|thurs|fri|satur|sun)day)./, (c) => c.toUpperCase())}. Ready to confirm, sir.` : reply };
}

/* ---------- "which one, sir?" ---------- */

const ORDER = ["first", "second", "third", "fourth", "fifth"];
const NTH = ["1st", "2nd", "3rd", "4th", "5th"];

/** Which of the things offered Dan means: by place ("the second one") or by words only one of them has. */
export function pickOne(said: string, offered: readonly string[]): number | null {
  const t = plain(said).replace(/^(?:(?:the|i mean|i meant|its|it was) )+/, "");
  const place = /^(\w+)(?: 1| option)?$/.exec(t)?.[1] ?? "";
  const numbered = /^(?:number|option) (\d)$/.exec(t)?.[1];
  const at = numbered ? Number(numbered) - 1 : place === "last" ? offered.length - 1 : Math.max(ORDER.indexOf(place), NTH.indexOf(place));
  if (at >= 0) return at < offered.length ? at : null;
  const named = offered.findIndex((o) => plain(o) === t);
  if (named >= 0) return named;
  const words = t.split(" ").filter((w) => !["1", "the", "a", "my", "for", "in", "about", "with", "one"].includes(w));
  if (!words.length) return null;
  const has = (o: string) => { const all = plain(o).split(/[^\p{L}\p{N}]+/u); return words.every((w) => all.includes(w)); };
  let hits = offered.map((o, i) => ({ o, i })).filter(({ o }) => has(o));
  // "Maths" is Maths, never Further Maths.
  if (hits.length > 1 && subjectNamed(words.join(" ")) && !words.includes("further")) hits = hits.filter(({ o }) => !/further/i.test(o));
  return hits.length === 1 ? hits[0]!.i : null;
}

/* ---------- "and eggs" ---------- */

const NOT_A_THING = /^(?:what|how|when|who|where|why|which|is|are|am|do|does|did|can|could|will|would|should|have|has|i|im|ive|id|ill|you|start|stop|pause|resume|log|put|plan|schedule|book|tell|read|show|give|make|change|move|tick|cross|save|undo|that|thats|this|it|its|then|now|yes|no|ok|okay|if|because|but|today|tonight|tomorrow|yesterday|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i;

/** One more thing for the list just used: "and eggs", "eggs too", "also call Gran", "add bread". */
export function another(said: string): string | null {
  const s = said.trim().replace(/[.!?]+$/, "");
  const m = /^(?:(?:oh|and|also|plus|ok|okay|yes|yeah),? +)+(.+)$/i.exec(s) ?? /^add +(.+)$/i.exec(s) ?? /^(.+?),? (?:too|as well)$/i.exec(s);
  const title = m?.[1]!.replace(/^(?:add|put) +/i, "").replace(/,? (?:too|as well|please)$/i, "").trim();
  return title && !NOT_A_THING.test(title.replace(/['’]/g, "")) && title.split(/\s+/).length <= 8 ? title : null;
}

/** "Say that again", "pardon?", "what did you say?" */
export const isRepeat = (said: string) =>
  /^(?:sorry )?(?:(?:say|repeat) (?:that|it)(?: again)?|say again|repeat|come again|pardon|sorry|what did you (?:just )?say|what was that|i (?:didnt|did not) (?:hear|catch) (?:that|you)|again)$/.test(plain(said));
