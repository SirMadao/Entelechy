/**
 * Skills: practising piano, chess, electronics, public speaking and philosophy (D-082, D-087).
 *
 * The plan is the skill plan's track (tracks.ts) and the time is ordinary
 * focus sessions (timer.ts), so neither is kept twice. Only what those cannot
 * say is stored here: which step a session was for, and each skill's own log.
 * Finishing a session never passes a test: Dan decides that separately.
 */
import { ACTIVITIES, addDays, mondayOf, type Activity } from "./chronos";
import { dayKey } from "./day";
import { MAX_PAGE_TEXT, MAX_PAGE_TITLE, MAX_SECTION, START_SECTIONS, type NoteSection, type Page, type PageBody, type SectionBody } from "./notebook";
import type { EntRecord } from "./records";
import { feedbackProblem, type TalkFeedbackBody } from "./speaking";
import { creditedSpans, LONG_SESSION_MS, startedAt, type CountedSession } from "./timer";
import { trackNow, type Track, type TrackResultBody } from "./tracks";

export const SKILLS = ["piano", "chess", "electronics", "speaking", "philosophy"] as const;
export type Skill = (typeof SKILLS)[number];

const builtIn = (name: string) => ACTIVITIES.find((a) => a.name === name)!.id;
export const SKILL_INFO: Record<Skill, { name: string; activity: string; minutes: number }> = {
  piano: { name: "Piano", activity: builtIn("Piano"), minutes: 30 },
  chess: { name: "Chess", activity: builtIn("Chess"), minutes: 5 },
  electronics: { name: "Electronics", activity: builtIn("Electronics"), minutes: 40 },
  speaking: { name: "Public speaking", activity: builtIn("Public speaking"), minutes: 5 },
  philosophy: { name: "Philosophy", activity: builtIn("Philosophy"), minutes: 30 },
};
/** The skill a track or an activity is for, by its name. */
export function skillNamed(name: string): Skill | null {
  const n = name.trim().toLowerCase();
  if (n === "speaking" || n === "speaking practice") return "speaking";
  return SKILLS.find((s) => SKILL_INFO[s].name.toLowerCase() === n) ?? null;
}
export const skillTrack = (tracks: readonly Track[], skill: Skill): Track | null => tracks.find((t) => skillNamed(t.name) === skill) ?? null;
/** The activity a practice session is timed as: Dan's own of that name if he has one, else the built-in. */
export const skillActivity = (active: readonly Activity[], skill: Skill): string =>
  active.find((a) => skillNamed(a.name) === skill)?.id ?? SKILL_INFO[skill].activity;

/* ---------- What is stored ---------- */

export const MAX_NOTE = 300;
export const MAX_TITLE = 100;
export const MAX_BARS = 200;
export const MAX_RATING = 4000;
export const MAX_PUZZLES = 999;
export const MAX_TALK_S = 4 * 3600;

/** What a focus session practised. `ref` is the session ID. The latest version holds the note. */
export interface SkillSessionBody { skill: Skill; track: string | null; step: number | null; note: string }
/** A piece Dan is learning. The one saved last is the current one. */
export interface PieceBody {
  title: string;
  /** Where it is from: a film, a book, a composer. May be empty. */
  from: string;
  /** One letter a bar: s steady, k shaky, u untried. */
  bars: string;
  /** The bars being practised, counting from 1. */
  focus: [number, number] | null;
  bpm: number | null;
  /** What to listen for when comparing takes. May be empty. */
  cue: string;
}
export const PLATFORMS = ["Chess.com", "Lichess", "Over the board"] as const;
export const CONTROLS = ["Rapid", "Blitz", "Bullet", "Daily", "Classical"] as const;
export const GAME_RESULTS = ["win", "draw", "loss"] as const;
export interface GameBody {
  on: string;
  platform: (typeof PLATFORMS)[number];
  control: (typeof CONTROLS)[number];
  /** Rating after the game, if Dan gave it. */
  rating: number | null;
  /** Null when only a rating was logged. */
  result: (typeof GAME_RESULTS)[number] | null;
  /** The one main mistake, or empty if the game was not reviewed. */
  mistake: string;
}
/** A game read from Chess.com or Lichess (chess-sync.ts). `ref` is made from its link. Dan's own changes are a `game.set` on the same `ref`, and win. */
export interface ImportBody extends Omit<GameBody, "mistake"> { /** When it ended. */ at: number; white: boolean; opponent: string; opening: string; url: string }
/** Dan's public usernames, empty if he has none there. Latest wins; `ref` is the record's own ID. */
export interface ChessAccountBody { chesscom: string; lichess: string }
export interface PuzzlesBody { on: string; solved: number; tried: number }
/** The rating Dan is aiming for, or null. Latest wins; `ref` is the record's own ID. */
export interface ChessGoalBody { rating: number | null }
export const STAGES = ["planning", "building", "testing", "passed"] as const;
export type Stage = (typeof STAGES)[number];
/** A build. Every save is kept, so its versions are the project's log. */
export interface ProjectBody { title: string; stage: Stage; outcome: string; /** The next test, or what Dan learnt once it has passed. */ next: string; step: number | null }
export interface TalkBody { title: string; on: string; seconds: number; score: number; improve: string; /** A line to try next time. May be empty. */ line: string }

export interface SkillBodies {
  "skill.session": SkillSessionBody;
  "piece.set": PieceBody;
  "game.set": GameBody;
  "puzzles.set": PuzzlesBody;
  "chess.goal": ChessGoalBody;
  "project.set": ProjectBody;
  "talk.set": TalkBody;
  /** Feedback on a recorded talk (D-092). `ref` is the talk's ID, so deleting the talk takes it too. Latest wins. */
  "talk.feedback": TalkFeedbackBody;
  "game.import": ImportBody;
  "chess.account": ChessAccountBody;
  /** Each skill's notebook (notebook.ts). A record without a skill is from before D-087, when only chess had one. */
  "notebook.section": SectionBody;
  "notebook.page": PageBody;
  /** Remove a piece, game, puzzle log, project, talk, or a notebook section or page. `ref` is its ID. */
  "skill.delete": Record<string, never>;
}
export const SKILL_KINDS = ["skill.session", "piece.set", "game.set", "puzzles.set", "chess.goal", "project.set", "talk.set", "talk.feedback", "game.import", "chess.account", "notebook.section", "notebook.page", "skill.delete"] as const satisfies readonly (keyof SkillBodies)[];

const FIELDS: Record<keyof SkillBodies, string[]> = {
  "skill.session": ["skill", "track", "step", "note"],
  "piece.set": ["title", "from", "bars", "focus", "bpm", "cue"],
  "game.set": ["on", "platform", "control", "rating", "result", "mistake"],
  "puzzles.set": ["on", "solved", "tried"],
  "chess.goal": ["rating"],
  "project.set": ["title", "stage", "outcome", "next", "step"],
  "talk.set": ["title", "on", "seconds", "score", "improve", "line"],
  "talk.feedback": ["measures", "lines", "review"],
  "game.import": ["on", "at", "platform", "control", "rating", "result", "white", "opponent", "opening", "url"],
  "chess.account": ["chesscom", "lichess"],
  "notebook.section": ["skill", "name", "order"],
  "notebook.page": ["skill", "title", "text", "section", "game"],
  "skill.delete": [],
};
const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max && v === v.trim();
const isDay = (v: unknown) => typeof v === "string" && /^20[2-9]\d-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));
const oneOf = (v: unknown, list: readonly unknown[]) => list.includes(v);
const orNull = (v: unknown, ok: (v: unknown) => boolean) => v === null || ok(v);
/** A Chess.com or Lichess username, or empty. */
export const isUser = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{0,30}$/.test(v);
const inBook = (v: unknown) => v === undefined || oneOf(v, SKILLS);
const isStep = (v: unknown) => orNull(v, (x) => isInt(x, 0, 51));

/** What is wrong with a Skills record's body, or null. `isId` is passed in, as records.ts owns it. */
export function skillProblem(kind: keyof SkillBodies, b: Record<string, unknown>, isId: (v: unknown) => boolean): string | null {
  if (!Object.keys(b).every((k) => FIELDS[kind].includes(k))) return "unexpected field";
  switch (kind) {
    case "skill.session":
      return !oneOf(b.skill, SKILLS) ? "bad skill" : !orNull(b.track, isId) ? "bad track" : !isStep(b.step) ? "bad step" : isText(b.note, MAX_NOTE) ? null : "bad note";
    case "piece.set": {
      if (!isText(b.title, MAX_TITLE) || !b.title) return "bad title";
      if (!isText(b.from, MAX_TITLE)) return "bad source";
      if (typeof b.bars !== "string" || b.bars.length < 1 || b.bars.length > MAX_BARS || /[^sku]/.test(b.bars)) return "bad bars";
      if (b.focus !== null) {
        const f = b.focus;
        if (!Array.isArray(f) || f.length !== 2 || !isInt(f[0], 1, b.bars.length) || !isInt(f[1], f[0], b.bars.length)) return "bad bar range";
      }
      if (!orNull(b.bpm, (v) => isInt(v, 20, 300))) return "bad tempo";
      return isText(b.cue, MAX_NOTE) ? null : "bad cue";
    }
    case "game.set":
      if (!isDay(b.on)) return "bad day";
      if (!oneOf(b.platform, PLATFORMS) || !oneOf(b.control, CONTROLS)) return "bad rating pool";
      if (!orNull(b.rating, (v) => isInt(v, 1, MAX_RATING))) return "bad rating";
      if (!orNull(b.result, (v) => oneOf(v, GAME_RESULTS))) return "bad result";
      if (b.rating === null && b.result === null) return "nothing logged";
      return isText(b.mistake, 40) ? null : "bad mistake";
    case "game.import":
      if (!isDay(b.on) || !isInt(b.at, 1, 1e14)) return "bad day";
      if (!oneOf(b.platform, PLATFORMS) || !oneOf(b.control, CONTROLS)) return "bad rating pool";
      if (!orNull(b.rating, (v) => isInt(v, 1, MAX_RATING)) || !oneOf(b.result, GAME_RESULTS)) return "bad result";
      if (typeof b.white !== "boolean" || !isText(b.opponent, 60) || !isText(b.opening, 100)) return "bad game";
      return isText(b.url, 300) && /^https:\/\/(www\.chess\.com|lichess\.org)\//.test(b.url) ? null : "bad link";
    case "chess.account":
      return isUser(b.chesscom) && isUser(b.lichess) ? null : "bad username";
    case "notebook.section":
      return !inBook(b.skill) ? "bad skill" : !isText(b.name, MAX_SECTION) || !b.name ? "bad name" : typeof b.order === "number" && Number.isFinite(b.order) ? null : "bad order";
    case "notebook.page":
      if (!inBook(b.skill)) return "bad skill";
      if (!isText(b.title, MAX_PAGE_TITLE)) return "bad title";
      if (typeof b.text !== "string" || b.text.length > MAX_PAGE_TEXT || !(b.title || b.text.trim())) return "bad text";
      return orNull(b.section, isId) && orNull(b.game, isId) ? null : "bad place";
    case "puzzles.set":
      return !isDay(b.on) ? "bad day" : !isInt(b.tried, 1, MAX_PUZZLES) || !isInt(b.solved, 0, b.tried) ? "bad puzzle count" : null;
    case "chess.goal":
      return orNull(b.rating, (v) => isInt(v, 1, MAX_RATING)) ? null : "bad rating";
    case "project.set":
      if (!isText(b.title, MAX_TITLE) || !b.title) return "bad title";
      return !oneOf(b.stage, STAGES) ? "bad stage" : !isText(b.outcome, MAX_NOTE) || !isText(b.next, MAX_NOTE) ? "bad text" : isStep(b.step) ? null : "bad step";
    case "talk.set":
      if (!isText(b.title, MAX_TITLE) || !b.title) return "bad title";
      if (!isDay(b.on)) return "bad day";
      if (!isInt(b.seconds, 1, MAX_TALK_S)) return "bad length";
      if (!isInt(b.score, 1, 10)) return "bad score";
      return isText(b.improve, MAX_NOTE) && isText(b.line, MAX_NOTE) ? null : "bad text";
    case "talk.feedback":
      return feedbackProblem(b);
    case "skill.delete":
      return null;
  }
}

/* ---------- Folding ---------- */

/** `at` is when it was first saved and `savedAt` when it last was. */
export type Saved<T> = T & { id: string; at: number; savedAt: number };
/** `from` is there when the game was read from its site. */
export type Game = Saved<GameBody> & { from?: ImportBody };
export interface SkillData {
  about: Map<string, SkillSessionBody>;
  /** Current piece first. */
  pieces: Saved<PieceBody>[];
  /** Oldest day first, as are puzzles and talks: they are read as a line through time. */
  games: Game[];
  puzzles: Saved<PuzzlesBody>[];
  talks: Saved<TalkBody>[];
  /** By talk. */
  feedback: Map<string, TalkFeedbackBody>;
  goal: number | null;
  account: ChessAccountBody;
  /** In Dan's order. */
  sections: NoteSection[];
  /** Last written first. */
  pages: Page[];
  /** Last saved first, each with every version it has had, newest first. */
  projects: (Saved<ProjectBody> & { log: (ProjectBody & { at: number })[] })[];
}

const older = (a: EntRecord, b: EntRecord) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1);

export function foldSkills(records: readonly EntRecord[]): SkillData {
  const deleted = new Set<string>();
  const versions = new Map<keyof SkillBodies, Map<string, EntRecord[]>>(SKILL_KINDS.map((k) => [k, new Map()]));
  for (const r of [...records].sort(older)) {
    if (r.kind === "skill.delete") deleted.add(r.ref);
    const refs = versions.get(r.kind as keyof SkillBodies);
    if (refs) refs.set(r.ref, [...(refs.get(r.ref) ?? []), r]);
  }
  const all = <K extends keyof SkillBodies>(kind: K) => [...versions.get(kind)!].filter(([id]) => !deleted.has(id)).map(([id, recs]) => {
    const last = recs.at(-1)!;
    return { recs, value: { ...(last.body as SkillBodies[K]), id, at: recs[0]!.createdAt, savedAt: last.createdAt } as Saved<SkillBodies[K]> };
  });
  const recent = (a: Saved<unknown>, b: Saved<unknown>) => b.savedAt - a.savedAt || (a.id < b.id ? 1 : -1);
  const byDay = (a: Saved<{ on: string }>, b: Saved<{ on: string }>) => a.on.localeCompare(b.on) || a.at - b.at || (a.id < b.id ? -1 : 1);
  const imported = all("game.import"), mine = new Map(all("game.set").map(({ value }) => [value.id, value]));
  const games: Game[] = imported.map(({ recs, value }) => {
    const set = mine.get(value.id);
    mine.delete(value.id);
    const from = recs.at(-1)!.body as ImportBody;
    const { on, platform, control, rating, result } = from;
    // Ordered by when it was played, not by when it was read.
    return { on, platform, control, rating, result, mistake: "", ...set, id: value.id, at: from.at, savedAt: (set ?? value).savedAt, from };
  });
  const own = new Map(all("notebook.section").map(({ value }) => [value.id, { id: value.id, skill: value.skill ?? "chess", name: value.name, order: value.order }]));
  const sections = [...Object.values(START_SECTIONS).flat().filter((s) => !own.has(s.id) && !deleted.has(s.id)), ...own.values()].sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
  const known = new Set(sections.map((s) => s.id));
  return {
    account: all("chess.account").map((x) => x.value).sort(recent).map(({ chesscom, lichess }) => ({ chesscom, lichess }))[0] ?? { chesscom: "", lichess: "" },
    sections,
    pages: all("notebook.page").map(({ value }) => ({ ...value, skill: value.skill ?? "chess", section: value.section && known.has(value.section) ? value.section : null })).sort(recent),
    about: new Map(all("skill.session").map(({ value }) => [value.id, { skill: value.skill, track: value.track, step: value.step, note: value.note }])),
    pieces: all("piece.set").map((x) => x.value).sort(recent),
    games: [...games, ...mine.values()].sort(byDay),
    puzzles: all("puzzles.set").map((x) => x.value).sort(byDay),
    talks: all("talk.set").map((x) => x.value).sort(byDay),
    feedback: new Map(all("talk.feedback").map(({ value: { measures, lines, review, id } }) => [id, { measures, lines, review }])),
    goal: all("chess.goal").map((x) => x.value).sort(recent)[0]?.rating ?? null,
    projects: all("project.set").map(({ recs, value }) => ({ ...value, log: recs.map((r) => ({ ...(r.body as ProjectBody), at: r.createdAt })).reverse() })).sort(recent),
  };
}

/* ---------- Practice time ---------- */

export interface PracticeRow { id: string; skill: Skill; at: number; ms: number; step: number | null; note: string }
/**
 * Finished practice, newest first: sessions started here, and any session of
 * that activity from Sanctuary. Pass every finished session, so overlapping
 * time counts once, as it does for XP. A session over three hours counts once
 * Dan has checked it (D-023).
 */
export function practiceRows(
  sessions: readonly (CountedSession & { activityId: string | null; confirmed: boolean })[],
  about: ReadonlyMap<string, SkillSessionBody>, activities: readonly Activity[],
): PracticeRow[] {
  const byActivity = new Map(activities.map((a) => [a.id, skillNamed(a.name)]));
  for (const s of SKILLS) byActivity.set(SKILL_INFO[s].activity, s);
  const credited = creditedSpans(sessions);
  return sessions.flatMap((s) => {
    const mine = about.get(s.id);
    const skill = mine?.skill ?? byActivity.get(s.activityId ?? "");
    if (!skill) return [];
    const ms = (credited.get(s.id) ?? []).reduce((n, p) => n + p.to - p.from, 0);
    return [{ id: s.id, skill, at: startedAt(s.events), ms: ms > LONG_SESSION_MS && !s.confirmed ? 0 : ms, step: mine?.step ?? null, note: mine?.note ?? "" }];
  }).sort((a, b) => b.at - a.at);
}
export const weekMs = (rows: readonly PracticeRow[], monday: string): number =>
  rows.reduce((n, r) => n + (mondayOf(dayKey(r.at)) === monday ? r.ms : 0), 0);

/* ---------- Levels and tests ---------- */

export interface TestResult { step: number; at: number; passed: boolean }
/** Every test Dan logged, oldest first. "Not passed" takes back a pass that stands, and is a retry otherwise. */
export function testLog(records: readonly EntRecord[], track: string): TestResult[] {
  const log: TestResult[] = [];
  for (const r of records.filter((x) => x.kind === "track.result" && x.ref === track).sort(older)) {
    const { step, passed } = r.body as TrackResultBody;
    const standing = log.findIndex((x) => x.step === step && x.passed);
    if (passed) { if (standing === -1) log.push({ step, at: r.createdAt, passed }); }
    else if (standing === -1) log.push({ step, at: r.createdAt, passed });
    else log.splice(standing, 1);
  }
  return log;
}

export interface Level { level: number; of: number; passed: number; complete: boolean }
/** The milestone Dan is on. The next one opens on the Monday after a pass. */
export function levelOf(track: Track, today: string): Level {
  const now = trackNow(track, today);
  const passed = track.passedAt.filter((p) => p !== null).length;
  const of = track.steps.length;
  const next = track.passedAt.indexOf(null);
  return { level: now.index === null ? (next === -1 ? of : next + 1) : now.index + 1, of, passed, complete: passed === of };
}

export interface PracticeWeek { monday: string; label: string; ms: number; result: "pass" | "retry" | null }
/** The plan's last six weeks, or every week so far: practice, and how the week's test went. */
export function practiceWeeks(track: Track, rows: readonly PracticeRow[], tests: readonly TestResult[], today: string, max = 6): PracticeWeek[] {
  const last = mondayOf(today);
  const first = [...rows.map((r) => mondayOf(dayKey(r.at))), ...tests.map((t) => mondayOf(dayKey(t.at))), track.start < last ? track.start : last].reduce((a, b) => (a < b ? a : b));
  const weeks: PracticeWeek[] = [];
  for (let monday = last; monday >= first && weeks.length < max; monday = addDays(monday, -7)) {
    const mine = tests.filter((t) => mondayOf(dayKey(t.at)) === monday);
    const number = Math.round((Date.parse(monday) - Date.parse(track.start)) / (7 * 86_400_000)) + 1;
    weeks.unshift({
      monday, label: number > 0 ? `W${number}` : `${Number(monday.slice(8))}/${Number(monday.slice(5, 7))}`, ms: weekMs(rows, monday),
      result: mine.some((t) => t.passed) ? "pass" : mine.length ? "retry" : null,
    });
  }
  return weeks;
}
/** A task in one line, and the rest of it: a plan's practice text can be a paragraph. */
export function splitTask(text: string): [task: string, rest: string] {
  const t = text.replace(/^Optional\. /, "");
  const m = /^.{12,}?[.!?](?=\s+[A-Z])/.exec(t);
  return m ? [m[0], t.slice(m[0].length).trim()] : [t, ""];
}

/* ---------- Piano ---------- */

/** Runs of shaky bars, counting from 1: "sskksk" gives [[3, 4], [6, 6]]. */
export const shakyRuns = (bars: string): [number, number][] => [...bars.matchAll(/k+/g)].map((m) => [m.index + 1, m.index + m[0].length]);
export const barsText = ([from, to]: readonly [number, number]) => (from === to ? `Bar ${from}` : `Bars ${from}–${to}`);

/* ---------- Chess ---------- */

export const poolOf = (g: Pick<GameBody, "platform" | "control">) => `${g.platform} · ${g.control}`;
/** The ratings Dan plays for most among his last 50 rated games, the latest if two are level. One stray blitz game doesn't change the page. */
export function mainPool(games: readonly GameBody[]): string | null {
  const n = new Map<string, number>();
  for (const g of games.filter((x) => x.rating !== null).slice(-50).reverse()) n.set(poolOf(g), (n.get(poolOf(g)) ?? 0) + 1);
  return [...n].reduce<[string, number] | null>((best, x) => (!best || x[1] > best[1] ? x : best), null)?.[0] ?? null;
}
/** The last rating logged in each week, oldest first, within one pool so the points compare. */
export function ratingWeeks(games: readonly Saved<GameBody>[], pool: string, max = 6): { on: string; rating: number }[] {
  const weeks = new Map<string, { on: string; rating: number }>();
  for (const g of games) if (g.rating !== null && poolOf(g) === pool) weeks.set(mondayOf(g.on), { on: g.on, rating: g.rating });
  return [...weeks.values()].slice(-max);
}
export function mistakeCounts(games: readonly GameBody[]): { mistake: string; games: number }[] {
  const n = new Map<string, number>();
  for (const g of games) if (g.mistake) n.set(g.mistake, (n.get(g.mistake) ?? 0) + 1);
  return [...n].map(([mistake, count]) => ({ mistake, games: count })).sort((a, b) => b.games - a.games || a.mistake.localeCompare(b.mistake));
}
/** The mistakes Dan can tag, each with a short drill that works on it. */
export const MISTAKES: readonly { name: string; drill: string; url: string }[] = [
  ["Loose pieces", "Five hanging pieces", "training/hangingPiece"],
  ["Missed forks", "Five knight forks", "training/fork"],
  ["Missed pins", "Five pins", "training/pin"],
  ["Back-rank mate", "Five back-rank mates", "training/backRankMate"],
  ["Missed mate", "Five mates in two", "training/mateIn2"],
  ["Ignored a threat", "Five defensive moves", "training/defensiveMove"],
  ["Opening trouble", "Eight safe opening moves", "analysis"],
  ["Endgame slip", "Two pawn endings", "practice"],
  ["Ran out of time", "Five easy puzzles at speed", "training/short"],
].map(([name, drill, path]) => ({ name: name!, drill: drill!, url: `https://lichess.org/${path}` }));
/** The drill for the mistake that keeps coming back, or null until one has. */
export function nextDrill(games: readonly GameBody[]) {
  const top = mistakeCounts(games)[0];
  return top && top.games > 1 ? MISTAKES.find((m) => m.name === top.mistake) ?? null : null;
}
