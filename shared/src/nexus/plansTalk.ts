/**
 * Plans, to-dos and progress by voice (D-100): "move chess to six", "push
 * everything back half an hour", "cancel my maths", "rename eggs to milk",
 * "note that ...", "what are my quests?". Read on the device, never sent to
 * the AI. Like the rest of Core, anything it is unsure of is null.
 */
import { blockTitle, londonInstant, minuteOfDay, type Activity, type BlockView } from "../chronos";
import { dayKey } from "../day";
import { MAX_TODO_TITLE, type TodoList } from "../todos";
import { resolveClock, resolveDay } from "./actions";
import { afternoon, DAY_WORDS, tidy } from "./commands";
import { asSaid, listFor } from "./deeds";

/** Which block: words from its name ("" is the next one), and the day if Dan said it. */
export interface BlockRef { name: string; day: string | null }

export type PlanAsk =
  /** `day` or `minute` is null when Dan didn't change it. `todo`: a day alone may also mean a to-do of that name. */
  | { ask: "block.move"; of: BlockRef; day: string | null; minute: number | null; todo: { list: TodoList; on: string } | null }
  | { ask: "block.shift"; of: BlockRef; by: number }
  /** Everything still to come today. */
  | { ask: "rest.shift"; by: number }
  | { ask: "block.cancel"; of: BlockRef }
  | { ask: "block.start"; of: BlockRef }
  | { ask: "todo.move"; title: string; to: { list: TodoList; on: string } }
  | { ask: "todo.rename"; title: string; to: string }
  /** `sure`: Dan named the list, so it can only be a to-do. */
  | { ask: "todo.remove"; title: string; sure: boolean }
  | { ask: "note"; text: string }
  | { ask: "level" | "quests" | "offers" | "plan" | "redo" }
  /** Words from the quest's name, or "" when Dan didn't say which. */
  | { ask: "quest.accept"; name: string };

const TIME = "\\d{1,2}(?:[:.]\\d{2})? ?(?:am|pm)?";
const DAY = "(?:today|tonight|tomorrow|(?:on |next )?(?:mon|tues|wednes|thurs|fri|satur|sun)day)";
const LIST = "(?:(?:my |the )?(?:(?:today|tomorrow|this week|next week|week|weekly|daily)s? )?(?:to[- ]?dos?(?: lists?)?|lists?))";
const re = (pattern: string) => new RegExp(`^(?:${pattern})$`);

/** "half an hour", "20 minutes", "an hour and a half", in minutes. */
function lengthOf(t: string): number | null {
  if (/^(?:a )?half (?:an? )?hour$/.test(t)) return 30;
  if (/^(?:a )?quarter of an hour$/.test(t)) return 15;
  const m = /^(an?|\d{1,3}) ?(hours?|hrs?|minutes?|mins?)( and a half)?$/.exec(t);
  if (!m) return null;
  const n = /^an?$/.test(m[1]!) ? 1 : Number(m[1]);
  const min = /^h/.test(m[2]!) ? n * 60 + (m[3] ? 30 : 0) : m[3] ? 0 : n;
  return min >= 1 && min <= 12 * 60 ? min : null;
}

/** "my maths block tomorrow", "tomorrow's chess", "the next one". Null for words that point at something else. */
function blockRef(words: string, now: number): BlockRef | null {
  let t = ` ${words} `;
  let day: string | null = null;
  const d = new RegExp(` (${DAY})s? `).exec(t);
  if (d) {
    day = resolveDay(d[1], now);
    t = t.replace(d[0], " ");
  }
  t = t.replace(/ (?:my|the|a|next|session|block|plan|slot|1|for|on)(?= )/g, "").replace(/\s+/g, " ").trim();
  if (/\b(?:it|that|this|them|these|those|timer|workout|stretch(?:es)?|quest|note|paper|sheet|list|to-?do|everything|all|screen|page)\b/.test(t)) return null;
  // With no name it has to be the next one: "cancel tomorrow" is too much to guess.
  return t || /\bnext\b/.test(words) ? { name: t, day } : null;
}

/** "to 6", "to tomorrow at 4", "to Friday": the new day and minute, each null when not said. */
function moveTo(t: string, now: number): { day: string | null; minute: number | null; when: string | null } | null {
  let rest = ` ${t} `;
  const d = DAY_WORDS.exec(rest);
  if (d) rest = rest.replace(d[0], " ");
  const day = d ? resolveDay(d[1], now) : null;
  if (d && !day) return null;
  const c = new RegExp(` (?:at |for )?(${TIME}) `).exec(rest);
  let minute = c ? resolveClock(c[1]!) : null;
  if (c) {
    if (minute === null) return null;
    if (afternoon(c[1]!, minute)) minute += 12 * 60;
    rest = rest.replace(c[0], " ");
  }
  return !rest.trim() && (day || minute !== null) ? { day, minute, when: d ? d[1]! : null } : null;
}

function blocks(t: string, now: number): PlanAsk | null {
  if (re("(?:start|begin|do) (?:my |the )?(?:next (?:block|plan|session|thing|1)|(?:block|plan))|start (?:whats|what is) next").test(t)) return { ask: "block.start", of: { name: "", day: null } };

  const shifted = (words: string, by: number): PlanAsk | null => {
    if (re("(?:everything|all of it|all my (?:blocks|plans)|my (?:whole )?(?:day|plans|schedule|blocks)|the rest(?: of (?:it|the day|today|my day))?|the day|today)(?: (?:today|else))?").test(words)) return { ask: "rest.shift", by };
    const of = blockRef(words, now);
    return of && { ask: "block.shift", of, by };
  };
  let m = re("(?:push|move|shift|put|knock) (.+?) (back|later|earlier|forward|forwards)(?: by)? (.+)").exec(t) ?? re("(?:bring|pull) (.+?) (forward|forwards|earlier)(?: by)? (.+)").exec(t);
  if (m) {
    const by = lengthOf(m[3]!);
    // "Forward" means earlier only after "bring" or "pull"; pushed forward could be either.
    if (by !== null && !(m[2]!.startsWith("forward") && !/^(?:bring|pull)/.test(t))) return shifted(m[1]!, /^(?:back|later)$/.test(m[2]!) ? by : -by);
  }
  m = re("(?:push|move|shift|put|bring) (.+?) (?:by )?((?:an?|half|\\d+)\\b.+?) (back|later|earlier)").exec(t);
  if (m) {
    const by = lengthOf(m[2]!);
    if (by !== null) return shifted(m[1]!, m[3] === "earlier" ? -by : by);
  }
  m = re("delay (.+?) (?:by )?((?:an?|half|\\d+)\\b.+)").exec(t);
  if (m) {
    const by = lengthOf(m[2]!);
    if (by !== null) return shifted(m[1]!, by);
  }

  m = re("(?:move|push|shift|change|reschedule|put off|postpone|bring|put)(?: back| forward)? (.+?)(?: back| forward)? (?:to|until|till) (?:be (?:on|at) )?(.+)").exec(t);
  if (m) {
    const to = moveTo(m[2]!, now);
    const of = to && blockRef(m[1]!, now);
    if (to && of) return { ask: "block.move", of, day: to.day, minute: to.minute, todo: to.when && to.minute === null ? listFor(to.when.replace(/^on /, ""), now) : null };
  }
  m = re("(?:cancel|call off|skip) (.+)").exec(t) ?? re("(?:take|get rid of|remove|delete) (.+?)(?: (?:off|from))? (?:my |the )?(?:plan|schedule|chronos|calendar|day)").exec(t);
  if (m) {
    const of = blockRef(m[1]!.replace(/ (?:off|from)$/, ""), now);
    return of && { ask: "block.cancel", of };
  }
  return null;
}

function todos(said: string, t: string, now: number): PlanAsk | null {
  const own = (pattern: string) => new RegExp(`^(?:${pattern})$`, "i").exec(said);
  let m = own(`(?:rename|change|reword) (?:the |my )?(?:to[- ]?do )?(.+?) (?:on|from) ${LIST} (?:to|as|into) (.+)`) ?? own("(?:rename|reword) (?:the |my )?(?:to[- ]?do )?(.+?) (?:to|as) (.+)") ?? own("change (?:the |my )?to[- ]?do (.+?) (?:to|into) (.+)");
  if (m && m[2]!.length <= MAX_TODO_TITLE) return { ask: "todo.rename", title: m[1]!, to: m[2]![0]!.toUpperCase() + m[2]!.slice(1) };
  m = re("(?:move|put|push) (?:the |my )?(.+?) (?:to|on|onto|over to) (?:my |the )?(today|tomorrow|this week|next week|(?:mon|tues|wednes|thurs|fri|satur|sun)day)s? (?:to[- ]?dos?(?: list)?|list)").exec(t)
    ?? re("(?:move|put|push) (?:the |my )?(?:to[- ]?do )?(.+?) (?:to|until|till) (this week|next week)").exec(t) ?? re("(?:move|put|push) (?:the |my )?to[- ]?do (.+?) (?:to|until|till) (.+)").exec(t);
  if (m) {
    const to = listFor(m[2], now);
    if (to) return { ask: "todo.move", title: m[1]!, to };
  }
  m = re(`(?:remove|delete|take|scrap|drop|cross) (?:the |my )?(.+?) (?:off|from|off of) ${LIST}`).exec(t) ?? re("(?:remove|delete|scrap|drop) (?:the |my )?to[- ]?do (.+)").exec(t);
  if (m) return { ask: "todo.remove", title: m[1]!, sure: true };
  m = re("(?:remove|delete) (?:the |my )?(.+)").exec(t);
  return m ? { ask: "todo.remove", title: m[1]!, sure: false } : null;
}

const NOTE = /^(?:(?:take|make|jot|write|add|save) (?:down )?(?:a |this )?(?:quick |new )?(?:note|down)|note(?: down)?|jot(?: this)? down)(?:[:,]| that| of| saying(?: that)?|(?= ))[:,]? (.+)$/i;

function progress(t: string): PlanAsk | null {
  if (re("(?:what|which) level am i(?: (?:on|at))?(?: now)?|(?:whats|what is) my (?:level|xp|rank)|how much xp (?:do i have|have i got)(?: now)?|how (?:far|much xp|long)(?: (?:is it|am i|do i need|to go))? (?:to|until|till|from|for) (?:the |my )?next level|how close am i to (?:the |my )?next level").test(t)) return { ask: "level" };
  if (re("(?:what|which) (?:quests|quest) (?:can i (?:take|accept|do|pick)|are (?:there|available|on offer))|(?:what|any) (?:new )?quests (?:are )?(?:on offer|available)|(?:suggest|give me|offer me) (?:a|some|new|another)(?: new)? quests?").test(t)) return { ask: "offers" };
  if (re("(?:whats|what is|what are|hows|how are|how is|tell me about|read(?: me)?(?: out)?) (?:my |the )?(?:weekly |current )?quests?(?: (?:going|doing|coming along|this week|for (?:the|this) week))*|what quests (?:do i have|have i got|am i on)(?: this week)?").test(t)) return { ask: "quests" };
  const accept = re("(?:accept|take(?: on)?|pick(?: up)?|start) (?:the |a |an |my |that )?(.*?) ?quest").exec(t);
  if (accept) return { ask: "quest.accept", name: /^(?:new|another|1)?$/.test(accept[1]!) ? "" : accept[1]! };
  if (re("(?:whats|what is) (?:on|in|left (?:on|in)|next (?:on|in)) (?:my |the )?(?:revision|study|a level) plan(?: (?:for )?(?:this week|today))?|(?:hows|how is) (?:my |the )?(?:revision|study|a level) plan(?: going| looking)?|am i (?:on track|behind|keeping up)(?: (?:with|on) (?:my |the )?(?:revision|study|a level)(?: plan)?)?|what does (?:my |the )?(?:revision|study) plan say").test(t)) return { ask: "plan" };
  if (re("(?:what|which|what questions|which questions|what marks|do i|how much|how many(?: questions)?)(?: do i)? (?:have|need) (?:anything |any questions |any marks |questions |marks )?to redo(?: today)?|(?:whats|what is) on (?:my |the )?redo(?: list)?|(?:anything|any questions|any marks|whats there|what is there) to redo(?: today)?").test(t)) return { ask: "redo" };
  return null;
}

/** A change to Dan's plans or lists, a note, or a question about how he is doing; null for anything else. */
export function parsePlans(said: string, now: number): PlanAsk | null {
  const own = asSaid(said);
  // "Add a note to vectors" is the revision Sheet's.
  const note = /^(?:add|write) (?:a |this )?note (?:to|on|for|in)\b/i.test(own) ? undefined : NOTE.exec(own)?.[1]?.trim();
  if (note && note.length > 1) return { ask: "note", text: note[0]!.toUpperCase() + note.slice(1) };
  const t = tidy(said).replace(/,/g, " ").replace(/\s+/g, " ").replace(/ (?:sir|nexus)$/, "").trim();
  return progress(t) ?? todos(own, t, now) ?? blocks(t, now);
}

const words = (s: string) => tidy(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * The blocks meant, still to come or under way: on the day Dan named, or the
 * first day that has one. "Maths" is never Further Maths. More than one means
 * Nexus should ask which.
 */
export function findBlocks(of: BlockRef, all: readonly BlockView[], activities: readonly Activity[], now: number): BlockView[] {
  const want = words(of.name);
  const open = all.filter((b) => !b.deleted && b.end > now).sort((a, b) => a.start - b.start);
  const named = open.filter((b) => {
    if (of.day && dayKey(b.start) !== of.day) return false;
    const has = words(blockTitle(b, activities));
    if (has.includes("further") && has.includes("maths") && want.includes("maths") && !want.includes("further")) return false;
    return want.every((w) => has.includes(w));
  });
  if (!want.length) {
    const next = named.find((b) => b.start > now);
    return next ? [next] : [];
  }
  const first = named[0];
  return first ? named.filter((b) => dayKey(b.start) === dayKey(first.start)) : [];
}

/** The block's new times, keeping its length, or null when it would run past midnight or into the past. */
export function movedTo(b: BlockView, day: string | null, minute: number | null, now: number): { start: number; end: number } | null {
  const on = day ?? dayKey(b.start);
  const from = minute ?? minuteOfDay(b.start);
  const start = londonInstant(on, from);
  const end = start + (b.end - b.start);
  return start > now && from + (b.end - b.start) / 60_000 <= 24 * 60 ? { start, end } : null;
}
