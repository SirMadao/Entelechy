/**
 * Athlete's scored sections (D-056): Workouts, Football and Athletics.
 *
 * Each section has tests (drills and measures Dan repeats, such as a 30 m
 * sprint, a 100 m or max push-ups), dated results for them, personal bests,
 * and a radar that turns his best recent result in each test into a 0 to 100
 * score per stat. Workout tests can also fill themselves from the workout log
 * (D-055). Football also has a match log, recovery notes and a tactics board.
 * Everything is kept as records (D-050) and worked out here; screens are
 * ChatGPT's to design.
 */
import { dayKey } from "./day";
import type { AthleteEvent } from "./progression/facts";
import type { EntRecord } from "./records";

export const SECTIONS = ["workouts", "football", "athletics"] as const;
export type Section = (typeof SECTIONS)[number];

/* ---------- limits (shared with record validation) ---------- */
export const MAX_TEST_NAME = 40;
export const MAX_RESULT_VALUE = 100_000;
export const MAX_NOTE = 80;
export const MAX_OPPONENT = 60;
export const MAX_POSITION = 20;
export const MAX_MATCH_MIN = 130;
export const MAX_MATCH_GOALS = 30;
export const MAX_BOARD_NAME = 40;
export const MAX_TOKENS = 30;
export const MAX_TOKEN_LABEL = 3;
export const MAX_RECOVERY_NOTE = 200;

/* ---------- stats (the radar's axes) ---------- */

export const STATS = {
  workouts: [
    { id: "push", label: "Push" },
    { id: "pull", label: "Pull" },
    { id: "legs", label: "Legs" },
    { id: "core", label: "Core" },
    { id: "endurance", label: "Endurance" },
  ],
  football: [
    { id: "passing", label: "Passing" },
    { id: "shooting", label: "Shooting" },
    { id: "dribbling", label: "Dribbling" },
    { id: "speed", label: "Speed" },
    { id: "stamina", label: "Stamina" },
  ],
  athletics: [
    { id: "sprint", label: "Sprint" },
    { id: "endurance", label: "Endurance" },
    { id: "jump", label: "Jump" },
    { id: "agility", label: "Agility" },
    { id: "strength", label: "Strength" },
  ],
} as const satisfies Record<Section, readonly { id: string; label: string }[]>;

export type StatId = (typeof STATS)[Section][number]["id"];
export const isStatOf = (section: Section, stat: unknown): stat is StatId => STATS[section].some((s) => s.id === stat);

/* ---------- tests ---------- */

/** "s" results are times in seconds (shown as m:ss over a minute); "m" and "cm" distances; "count" reps, touches or hits out of N. */
export const UNITS = ["s", "m", "cm", "count"] as const;
export type Unit = (typeof UNITS)[number];

/**
 * A test and how it scores on the radar: `floor` scores 0 and `target` scores
 * 100, in a straight line between. For a "lower is better" test (a sprint) the
 * floor is the slower time. `sporttest.set` carries the whole test, latest wins.
 */
export interface TestBody {
  section: Section;
  name: string;
  unit: Unit;
  better: "higher" | "lower";
  stat: StatId;
  floor: number;
  target: number;
  /**
   * Workouts only: also take results from the workout log. The best set of
   * this exercise in each workout (most reps, or longest hold for "s") counts
   * as a result, so logging push-ups fills "Max push-ups" by itself.
   */
  exercise?: string;
}
export interface SportTest extends TestBody {
  id: string;
  /** True for a starter test Entelechy ships (Dan can still edit or hide it). */
  builtIn: boolean;
}

const bid = (n: number) => `00000000-0000-7000-8000-${n.toString(16).padStart(12, "0")}`;

/**
 * Starter tests. The floors and targets are guesses for a fit 17-year-old,
 * not published norms: Dan should edit them to his own standard (Q75).
 */
type Row = readonly [number, Section, string, Unit, "higher" | "lower", StatId, number, number, string?];
const ROWS: readonly Row[] = [
  // Workouts: each fills itself from the workout log too.
  [0x301, "workouts", "Max push-ups", "count", "higher", "push", 10, 60, "Push-ups"],
  [0x302, "workouts", "Max dips", "count", "higher", "push", 3, 30, "Dips"],
  [0x303, "workouts", "Max pull-ups", "count", "higher", "pull", 0, 20, "Pull-ups"],
  [0x304, "workouts", "Max inverted rows", "count", "higher", "pull", 5, 30, "Inverted rows"],
  [0x305, "workouts", "Max squats", "count", "higher", "legs", 20, 100, "Squats"],
  [0x306, "workouts", "Wall sit", "s", "higher", "legs", 30, 180, "Wall sit"],
  [0x307, "workouts", "Plank hold", "s", "higher", "core", 30, 240, "Plank"],
  [0x308, "workouts", "Max sit-ups", "count", "higher", "core", 15, 70, "Sit-ups"],
  [0x309, "workouts", "Burpees in 3 minutes", "count", "higher", "endurance", 20, 60],
  [0x30a, "workouts", "Max jumping jacks", "count", "higher", "endurance", 40, 200, "Jumping jacks"],
  // Football
  [0x101, "football", "Passes through a gate at 20 m (of 10)", "count", "higher", "passing", 2, 9],
  [0x102, "football", "Weak-foot passes through a gate (of 10)", "count", "higher", "passing", 1, 8],
  [0x103, "football", "Shots on target (of 10)", "count", "higher", "shooting", 2, 9],
  [0x104, "football", "Shots into the corners (of 10)", "count", "higher", "shooting", 0, 6],
  [0x105, "football", "Cone slalom with the ball", "s", "lower", "dribbling", 15, 9],
  [0x106, "football", "Keepy-uppies", "count", "higher", "dribbling", 20, 300],
  [0x107, "football", "30 m sprint", "s", "lower", "speed", 5.2, 4.0],
  [0x108, "football", "10 m sprint", "s", "lower", "speed", 2.3, 1.65],
  [0x109, "football", "Yo-Yo IR1 distance", "m", "higher", "stamina", 400, 2400],
  // Athletics
  [0x201, "athletics", "60 m", "s", "lower", "sprint", 9.0, 7.0],
  [0x202, "athletics", "100 m", "s", "lower", "sprint", 14.5, 11.0],
  [0x203, "athletics", "200 m", "s", "lower", "sprint", 30, 22.5],
  [0x204, "athletics", "400 m", "s", "lower", "sprint", 70, 50],
  [0x205, "athletics", "800 m", "s", "lower", "endurance", 165, 120],
  [0x206, "athletics", "1500 m", "s", "lower", "endurance", 360, 250],
  [0x207, "athletics", "5 km", "s", "lower", "endurance", 1800, 1020],
  [0x208, "athletics", "Long jump", "m", "higher", "jump", 3.5, 6.5],
  [0x209, "athletics", "High jump", "m", "higher", "jump", 1.2, 1.85],
  [0x20a, "athletics", "Standing long jump", "m", "higher", "jump", 1.8, 2.8],
  [0x20b, "athletics", "5-10-5 shuttle", "s", "lower", "agility", 6.0, 4.4],
  [0x20c, "athletics", "Illinois agility run", "s", "lower", "agility", 19.5, 15.0],
  [0x20d, "athletics", "Shot put", "m", "higher", "strength", 6, 13],
  [0x20e, "athletics", "Overhead medicine ball throw (3 kg)", "m", "higher", "strength", 5, 13],
];
export const BUILT_IN_TESTS: readonly SportTest[] = ROWS.map(([n, section, name, unit, better, stat, floor, target, exercise]) => ({
  id: bid(n), section, name, unit, better, stat, floor, target, ...(exercise ? { exercise } : {}), builtIn: true,
}));

export const isBuiltInTest = (id: string) => BUILT_IN_TESTS.some((t) => t.id === id);

/* ---------- results and matches ---------- */

/** One dated result of one test. `note` is optional ("wet pitch", "county champs"). */
export interface ResultBody { testId: string; at: number; value: number; note?: string }
export interface SportResult extends ResultBody {
  id: string;
  /** Set when the result was taken from a logged workout (D-055) rather than entered as a test. */
  workoutId?: string;
}

/** A football match Dan played. Scores are optional (a kickabout). */
export interface MatchBody {
  at: number;
  opponent: string;
  /** Goals for and against Dan's team; both or neither. */
  scoreFor?: number;
  scoreAgainst?: number;
  minutes: number;
  goals: number;
  assists: number;
  position?: string;
  /** Dan's own rating of how he played, 1 to 10. */
  rating?: number;
  note?: string;
}
export interface Match extends MatchBody { id: string }

/** A dated recovery note (Euly's lesson: nothing is assumed on a day with no entry). Soreness and energy are 1 to 5. */
export interface RecoveryBody { on: string; soreness?: number; energy?: number; note: string }
export interface Recovery extends RecoveryBody { id: string }

/* ---------- tactics board ---------- */

export const SIDES = ["team", "opponent", "ball"] as const;
export type Side = (typeof SIDES)[number];

/**
 * How each side is drawn (Dan: "red square opponents, blue square teammates").
 * The exact shades are the designer's to tune within the HUD palette.
 */
export const TOKEN_STYLE: Record<Side, { shape: "square" | "circle"; colour: string; name: string }> = {
  team: { shape: "square", colour: "#3b82f6", name: "Teammate" },
  opponent: { shape: "square", colour: "#ef4444", name: "Opponent" },
  ball: { shape: "circle", colour: "#f5f5f5", name: "Ball" },
};

/** A token at (x, y), each 0 to 1 from the top-left of the pitch drawn. `label` is a shirt number or "ME". */
export interface Token { side: Side; x: number; y: number; label?: string }
/** A saved board: the whole board again on each save, latest wins. Half pitch has the goal at the top. */
export interface BoardBody { name: string; pitch: "half" | "full"; tokens: Token[] }
export interface Board extends BoardBody { id: string; savedAt: number }

const round = (v: number) => Math.round(v * 1000) / 1000;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Move a token by (dx, dy), kept on the pitch: for dragging and arrow keys. Returns a new board. */
export function moveToken<B extends BoardBody>(board: B, index: number, dx: number, dy: number): B {
  return { ...board, tokens: board.tokens.map((t, i) => (i === index ? { ...t, x: round(clamp01(t.x + dx)), y: round(clamp01(t.y + dy)) } : t)) };
}

/** Add a token (a new one appears near the middle, a little offset per side so they don't stack). */
export function addToken<B extends BoardBody>(board: B, side: Side, label?: string): B {
  if (board.tokens.length >= MAX_TOKENS) return board;
  const same = board.tokens.filter((t) => t.side === side).length;
  const y = side === "opponent" ? 0.35 : side === "team" ? 0.65 : 0.5;
  const x = clamp01(0.5 + ((same % 5) - 2) * 0.08);
  return { ...board, tokens: [...board.tokens, { side, x: round(x), y: round(y), ...(label ? { label } : {}) }] };
}

export const FORMATIONS = ["4-4-2", "4-3-3", "4-2-3-1", "3-5-2"] as const;
export type Formation = (typeof FORMATIONS)[number];

const LINES: Record<Formation, number[]> = {
  "4-4-2": [4, 4, 2],
  "4-3-3": [4, 3, 3],
  "4-2-3-1": [4, 2, 3, 1],
  "3-5-2": [3, 5, 2],
};

/**
 * Eleven players in a formation on a full pitch. The team defends the bottom
 * goal and opponents the top one, so an opponents' formation is mirrored.
 */
export function formation(shape: Formation, side: "team" | "opponent"): Token[] {
  const lines = LINES[shape];
  const out: Token[] = [{ side, x: 0.5, y: 0.95, label: "1" }];
  let shirt = 2;
  lines.forEach((count, li) => {
    // Lines spread from just outside the box (0.8) to just short of halfway (0.55).
    const y = lines.length === 1 ? 0.7 : 0.8 - (li * 0.25) / (lines.length - 1);
    for (let i = 0; i < count; i++) {
      const x = (i + 1) / (count + 1);
      out.push({ side, x: round(x), y: round(y), label: String(shirt++) });
    }
  });
  return side === "team" ? out : out.map((t) => ({ ...t, x: round(1 - t.x), y: round(1 - t.y) }));
}

/* ---------- folding records ---------- */

export interface SportData {
  /** Every test not hidden, built-in ones (with Dan's edits) first, then his own in the order made. */
  tests: SportTest[];
  /** Oldest first. */
  results: SportResult[];
  /** Oldest first. */
  matches: Match[];
  /** Most recently saved first. */
  boards: Board[];
  /** Newest day first. */
  recovery: Recovery[];
}

const later = (a: { at: number; id: string }, b: { at: number; id: string }) => a.at > b.at || (a.at === b.at && a.id > b.id);
const byAt = <T extends { at: number; id: string }>(a: T, b: T) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export const SPORT_KINDS = [
  "sporttest.set", "result.create", "result.edit", "match.create", "match.edit", "board.set", "recovery.create", "recovery.edit", "sport.delete",
] as const;

/** Tests, results, matches and boards, with deleted ones left out and the latest edit of each. */
export function foldSport(records: readonly EntRecord[]): SportData {
  const deleted = new Set(records.filter((r) => r.kind === "sport.delete").map((r) => r.ref));
  const latest = <B>(kinds: string[]) => {
    const m = new Map<string, { body: B; at: number; id: string; first: number }>();
    for (const r of records) {
      if (!kinds.includes(r.kind) || deleted.has(r.ref)) continue;
      const next = { body: r.body as B, at: r.createdAt, id: r.id, first: r.createdAt };
      const prev = m.get(r.ref);
      if (!prev) m.set(r.ref, next);
      else if (later(next, prev)) m.set(r.ref, { ...next, first: Math.min(prev.first, next.first) });
      else prev.first = Math.min(prev.first, next.first);
    }
    return m;
  };
  const testEdits = latest<TestBody>(["sporttest.set"]);
  const tests: SportTest[] = [];
  for (const t of BUILT_IN_TESTS) {
    if (deleted.has(t.id)) continue;
    const edit = testEdits.get(t.id);
    tests.push(edit ? { ...edit.body, id: t.id, section: t.section, builtIn: true } : { ...t });
  }
  const own = [...testEdits.entries()].filter(([id]) => !isBuiltInTest(id)).sort((a, b) => a[1].first - b[1].first || (a[0] < b[0] ? -1 : 1));
  for (const [id, v] of own) tests.push({ ...v.body, id, builtIn: false });

  const known = new Set(tests.map((t) => t.id));
  const results = [...latest<ResultBody>(["result.create", "result.edit"]).entries()]
    .map(([id, v]) => ({ id, ...v.body }))
    .filter((r) => known.has(r.testId))
    .sort(byAt);
  const matches = [...latest<MatchBody>(["match.create", "match.edit"]).entries()].map(([id, v]) => ({ id, ...v.body })).sort(byAt);
  const boards = [...latest<BoardBody>(["board.set"]).entries()]
    .map(([id, v]) => ({ id, ...v.body, savedAt: v.at }))
    .sort((a, b) => b.savedAt - a.savedAt || (a.id < b.id ? 1 : -1));
  const recovery = [...latest<RecoveryBody>(["recovery.create", "recovery.edit"]).entries()]
    .map(([id, v]) => ({ id, ...v.body }))
    .sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : a.id < b.id ? 1 : -1));
  return { tests, results, matches, boards, recovery };
}

/** The workout log's shape, as far as this file needs it (shared/src/athlete.ts). */
interface LoggedWorkout { id: string; at: number; exercises: { name: string; sets: { reps: number; seconds?: number }[] }[] }
const nameKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Results taken from the workout log for tests that name an exercise: the
 * best set of that exercise in each workout (most reps; longest hold for a
 * test in seconds). Merge them with entered results using `withWorkouts`.
 */
export function workoutResults(tests: readonly SportTest[], workouts: readonly LoggedWorkout[]): SportResult[] {
  const out: SportResult[] = [];
  for (const t of tests) {
    if (!t.exercise) continue;
    const k = nameKey(t.exercise);
    for (const w of workouts) {
      let best = 0;
      for (const e of w.exercises) {
        if (nameKey(e.name) !== k) continue;
        for (const set of e.sets) best = Math.max(best, t.unit === "s" ? set.seconds ?? 0 : set.reps);
      }
      if (best > 0) out.push({ id: `${w.id}:${t.id}`, testId: t.id, at: w.at, value: best, workoutId: w.id });
    }
  }
  return out;
}

/** Entered results and workout-log results together, oldest first. */
export function withWorkouts(data: Pick<SportData, "tests" | "results">, workouts: readonly LoggedWorkout[]): SportResult[] {
  return [...data.results, ...workoutResults(data.tests, workouts)].sort(byAt);
}

/* ---------- scoring and records ---------- */

/** Is `a` a better result than `b` for this test? */
export const beats = (test: Pick<TestBody, "better">, a: number, b: number) => (test.better === "lower" ? a < b : a > b);

/** A result as a 0 to 100 score: floor is 0, target is 100, clamped. */
export function testScore(test: Pick<TestBody, "floor" | "target">, value: number): number {
  if (test.target === test.floor) return value === test.target ? 100 : 0;
  const s = ((value - test.floor) / (test.target - test.floor)) * 100;
  return Math.round(Math.min(100, Math.max(0, s)));
}

export interface TestSummary {
  test: SportTest;
  /** Oldest first. */
  results: SportResult[];
  latest: SportResult | null;
  /** Personal best: the best result ever (earliest if tied). */
  best: SportResult | null;
  /** The latest result is a new personal best (beat every earlier result). */
  latestIsBest: boolean;
}

/** One test's history, personal best and latest. Results are only ever compared within the same test. */
export function testSummary(test: SportTest, results: readonly SportResult[], before = Infinity): TestSummary {
  const mine = results.filter((r) => r.testId === test.id && r.at < before);
  let best: SportResult | null = null;
  for (const r of mine) if (!best || beats(test, r.value, best.value)) best = r;
  const latest = mine.at(-1) ?? null;
  const earlier = mine.slice(0, -1);
  const latestIsBest = !!latest && earlier.length > 0 && earlier.every((r) => beats(test, latest.value, r.value));
  return { test, results: mine, latest, best, latestIsBest };
}

/** Results of the same test that beat every earlier one, newest first: for a "Personal records" feed. */
export function personalBests(tests: readonly SportTest[], results: readonly SportResult[], section?: Section): SportResult[] {
  const byId = new Map(tests.map((t) => [t.id, t]));
  const bestSoFar = new Map<string, number>();
  const out: SportResult[] = [];
  for (const r of results) {
    const t = byId.get(r.testId);
    if (!t || (section && t.section !== section)) continue;
    const prev = bestSoFar.get(t.id);
    if (prev === undefined || beats(t, r.value, prev)) {
      if (prev !== undefined) out.push(r);
      bestSoFar.set(t.id, r.value);
    }
  }
  return out.reverse();
}

/* ---------- the radar ---------- */

/** How far back a result still counts towards the radar. */
export const RADAR_WINDOW_DAYS = 90;
const DAY_MS = 86_400_000;

export interface RadarAxis {
  stat: StatId;
  label: string;
  /** 0 to 100, or null when no test of this stat has a result in the window (draw it empty, not as zero). */
  score: number | null;
  /** The tests that made the score: each one's best result in the window. */
  from: { test: SportTest; result: SportResult; score: number }[];
}
export interface Radar {
  section: Section;
  asOf: number;
  axes: RadarAxis[];
  /** Mean of the axes that have a score, or null if none do. */
  overall: number | null;
  /** Axes with a score; the UI may want three or more before drawing a shape. */
  filled: number;
}

/**
 * The radar for a section at `asOf`: each stat is the mean score of its tests,
 * each test scored by its best result in the last 90 days. Call it again with
 * an earlier `asOf` (say 90 days ago) to overlay how Dan has changed.
 */
export function radar(section: Section, tests: readonly SportTest[], results: readonly SportResult[], asOf: number, windowDays = RADAR_WINDOW_DAYS): Radar {
  const from = asOf - windowDays * DAY_MS;
  const axes: RadarAxis[] = STATS[section].map(({ id, label }) => {
    const used: RadarAxis["from"] = [];
    for (const t of tests) {
      if (t.section !== section || t.stat !== id) continue;
      let best: SportResult | null = null;
      for (const r of results) if (r.testId === t.id && r.at > from && r.at <= asOf && (!best || beats(t, r.value, best.value))) best = r;
      if (best) used.push({ test: t, result: best, score: testScore(t, best.value) });
    }
    const score = used.length ? Math.round(used.reduce((s, u) => s + u.score, 0) / used.length) : null;
    return { stat: id, label, score, from: used };
  });
  const scored = axes.filter((a) => a.score !== null);
  const overall = scored.length ? Math.round(scored.reduce((s, a) => s + a.score!, 0) / scored.length) : null;
  return { section, asOf, axes, overall, filled: scored.length };
}

/* ---------- matches ---------- */

export interface MatchSummary {
  played: number;
  minutes: number;
  goals: number;
  assists: number;
  won: number;
  drawn: number;
  lost: number;
  /** Goals plus assists per 90 minutes played, one decimal, or null with no minutes. */
  contributionsPer90: number | null;
  /** Mean of Dan's own ratings, one decimal, or null if none. */
  averageRating: number | null;
}

/** Totals for matches on London days from `fromDay` to `toDay` inclusive (both optional). */
export function matchSummary(matches: readonly Match[], fromDay?: string, toDay?: string): MatchSummary {
  const ms = matches.filter((m) => (!fromDay || dayKey(m.at) >= fromDay) && (!toDay || dayKey(m.at) <= toDay));
  const sum = (f: (m: Match) => number) => ms.reduce((s, m) => s + f(m), 0);
  const minutes = sum((m) => m.minutes);
  const goals = sum((m) => m.goals);
  const assists = sum((m) => m.assists);
  const scored = ms.filter((m) => m.scoreFor !== undefined && m.scoreAgainst !== undefined);
  const rated = ms.filter((m) => m.rating !== undefined);
  return {
    played: ms.length,
    minutes,
    goals,
    assists,
    won: scored.filter((m) => m.scoreFor! > m.scoreAgainst!).length,
    drawn: scored.filter((m) => m.scoreFor === m.scoreAgainst).length,
    lost: scored.filter((m) => m.scoreFor! < m.scoreAgainst!).length,
    contributionsPer90: minutes ? Math.round(((goals + assists) * 90 * 10) / minutes) / 10 : null,
    averageRating: rated.length ? Math.round((rated.reduce((s, m) => s + m.rating!, 0) * 10) / rated.length) / 10 : null,
  };
}

/** The football season holding a London day: 1 August to 31 July. */
export function seasonOf(day: string): { from: string; to: string; label: string } {
  const y = Number(day.slice(0, 4));
  const start = day.slice(5) >= "08-01" ? y : y - 1;
  return { from: `${start}-08-01`, to: `${start + 1}-07-31`, label: `${start}/${String(start + 1).slice(2)}` };
}

/** A time in seconds as Dan reads it: "11.42" under a minute, "4:05.3" or "17:32" over. */
export function formatValue(value: number, unit: Unit): string {
  if (unit !== "s") return unit === "count" ? String(value) : `${value} ${unit}`;
  if (value < 60) return value.toFixed(2);
  // Round before splitting, so 119.97 is "2:00.0" and never "1:60.0".
  const tenths = Math.round(value * 10);
  const m = Math.floor(tenths / 600);
  const s = (tenths - m * 600) / 10;
  return `${m}:${Number.isInteger(value) ? String(s).padStart(2, "0") : s.toFixed(1).padStart(4, "0")}`;
}

/** What earns XP (D-057): every match, and every entered test result (workout-log results already earn as workouts). */
export function sportEvents(data: Pick<SportData, "matches" | "results">): AthleteEvent[] {
  return [
    ...data.matches.map((m) => ({ id: m.id, kind: "match" as const, at: m.at })),
    ...data.results.filter((r) => !r.workoutId).map((r) => ({ id: r.id, kind: "test" as const, at: r.at })),
  ];
}
