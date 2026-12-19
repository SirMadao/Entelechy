/**
 * Training plans for a hybrid athlete who is also a student (D-063,
 * research/R11-hybrid-athlete.md). Sessions are templates for the workout log:
 * starting one fills the workout form with its exercises, and each exercise
 * shows a target worked out from Dan's last numbers (double progression).
 * Nothing new is stored: a workout logged from a session carries the
 * session's title, which is how the week's rotation knows what is done.
 *
 * Everything is bodyweight or uses things at home (a sturdy table for rows,
 * two chairs for dips, a step, a wall, open space or a park for running).
 */
import { addDays } from "./chronos";
import { dayKey } from "./day";
import { lastNumbers, type Move, type StretchKind, type Workout, type WorkoutSet } from "./athlete";

export type Progress = "reps" | "hold" | "sets" | "none";

export interface PlanExercise {
  /** Matches the workout log by name, so "Push-ups" also fills the Max push-ups test. */
  name: string;
  /** Planned sets. For "sets" progression, the starting number. */
  sets: number;
  /** For "sets" progression: the most sets before the session is made harder another way. */
  maxSets?: number;
  /** Rep range per set ("reps"), or reps per set for fixed work. */
  reps?: readonly [number, number];
  /** Hold or work time range per set in seconds ("hold"), or fixed time for "sets" work. */
  seconds?: readonly [number, number];
  /** Each side counts as one set's reps: log the reps per side. */
  perSide?: boolean;
  /** Rest between sets, in seconds. */
  rest: number;
  progress: Progress;
  cue: string;
  /** What to do once the top of the range is reached on every set. */
  harder?: string;
}

export type Focus = "strength" | "speed" | "engine" | "aerobic" | "minimum";

export interface Session {
  id: string;
  title: string;
  focus: Focus;
  minutes: number;
  /** One line on why the session exists. */
  why: string;
  /** Before the first exercise. */
  warmUp: string;
  exercises: readonly PlanExercise[];
}

const PREVENTION_WHY = "Nordics and Copenhagens are the two best-evidenced injury-prevention exercises in football.";

export const SESSIONS: readonly Session[] = [
  {
    id: "strength-a", title: "Strength A · legs and push", focus: "strength", minutes: 40,
    why: "Single-leg strength and pushing power, plus the hamstring and groin work that keeps sprinters and footballers playing. " + PREVENTION_WHY,
    warmUp: "5 min: easy jog or skipping, then 10 leg swings each way, 10 reverse lunges, 10 push-ups at half effort.",
    exercises: [
      { name: "Bulgarian split squats", sets: 3, reps: [8, 12], perSide: true, rest: 90, progress: "reps", cue: "Rear foot on a chair. Lower under control until the back knee nearly touches.", harder: "Wear a loaded backpack or take 3 seconds to lower." },
      { name: "Push-ups", sets: 3, reps: [8, 20], rest: 90, progress: "reps", cue: "Body in one line, chest to a fist's height off the floor.", harder: "Raise your feet on a chair." },
      { name: "Single-leg Romanian deadlift", sets: 3, reps: [8, 12], perSide: true, rest: 60, progress: "reps", cue: "Hinge at the hip with a soft knee. Hips stay square.", harder: "Hold a loaded backpack." },
      { name: "Pike push-ups", sets: 3, reps: [6, 12], rest: 90, progress: "reps", cue: "Hips high, lower the head between the hands.", harder: "Raise your feet on a chair." },
      { name: "Nordic hamstring curls", sets: 2, reps: [3, 6], rest: 120, progress: "reps", cue: "Feet anchored under a sofa. Lower as slowly as you can, catch yourself with your hands.", harder: "Pause halfway down for 2 seconds." },
      { name: "Copenhagen plank", sets: 2, seconds: [15, 30], perSide: true, rest: 60, progress: "hold", cue: "Top leg on a chair, hips lifted in a straight line. Start with the knee on the chair.", harder: "Move the chair to the ankle instead of the knee." },
    ],
  },
  {
    id: "speed", title: "Speed and power", focus: "speed", minutes: 35,
    why: "Speed is trained fresh and with full rest. Done tired it turns into conditioning and teaches you to run slowly.",
    warmUp: "10 min: easy jog, then A-skips, high knees, butt kicks and 3 build-up runs at 60, 75 and 90%.",
    exercises: [
      { name: "Pogo jumps", sets: 3, reps: [15, 20], rest: 60, progress: "reps", cue: "Stiff ankles, quick contacts, barely bend the knees." },
      { name: "Broad jumps", sets: 4, reps: [3, 3], rest: 90, progress: "none", cue: "Swing the arms, jump far, stick the landing for 2 seconds." },
      { name: "Lateral bounds", sets: 3, reps: [4, 6], perSide: true, rest: 60, progress: "reps", cue: "Push sideways off one leg, land on the other and hold." },
      { name: "Acceleration sprints 20 m", sets: 6, reps: [1, 1], rest: 90, progress: "none", cue: "Start from a split stance. Walk back to recover: every rep at full speed." },
      { name: "Flying sprints 20 m", sets: 4, reps: [1, 1], rest: 150, progress: "none", cue: "Build up over 20 m, then sprint 20 m flat out. Stop if a rep feels slower." },
    ],
  },
  {
    id: "strength-b", title: "Strength B · pull and posterior chain", focus: "strength", minutes: 40,
    why: "Pulling balances all the pushing, and strong glutes, calves and Achilles carry sprinting and change of direction.",
    warmUp: "5 min: easy jog or skipping, then 10 glute bridges, 10 cossack shifts, 5 slow inverted rows.",
    exercises: [
      { name: "Pull-ups", sets: 3, reps: [3, 10], rest: 120, progress: "reps", cue: "Full hang to chin over the bar. No bar? Skip and do an extra set of rows.", harder: "Take 3 seconds to lower." },
      { name: "Inverted rows", sets: 3, reps: [8, 15], rest: 90, progress: "reps", cue: "Under a sturdy table, body straight, pull the chest to the edge.", harder: "Raise your feet on a chair." },
      { name: "Single-leg glute bridges", sets: 3, reps: [10, 15], perSide: true, rest: 60, progress: "reps", cue: "Drive through the heel and hold the top for a second.", harder: "Shoulders on the sofa, pause 3 seconds at the top." },
      { name: "Dips", sets: 3, reps: [5, 12], rest: 90, progress: "reps", cue: "Between two sturdy chairs, shoulders down, elbows back.", harder: "Take 3 seconds to lower." },
      { name: "Single-leg calf raises", sets: 3, reps: [12, 20], perSide: true, rest: 60, progress: "reps", cue: "On a step, full range: heel below the step to tiptoe.", harder: "Hold a loaded backpack." },
      { name: "Cossack squats", sets: 2, reps: [6, 10], perSide: true, rest: 60, progress: "reps", cue: "Wide stance, sit into one hip with the other leg straight." },
      { name: "Side plank", sets: 2, seconds: [30, 45], perSide: true, rest: 45, progress: "hold", cue: "Hips high, body in one line.", harder: "Lift the top leg." },
    ],
  },
  {
    id: "engine", title: "Engine · intervals", focus: "engine", minutes: 30,
    why: "Repeated hard efforts are what football asks for. Short intervals build the engine without long sessions.",
    warmUp: "10 min easy jog with 3 build-up runs.",
    exercises: [
      { name: "Hard intervals 60 s", sets: 6, maxSets: 10, seconds: [60, 60], rest: 60, progress: "sets", cue: "Hard but even: the last rep as fast as the first. Walk or jog the 60 s between.", harder: "Make the efforts 90 s with 60 s between." },
      { name: "Easy cool-down jog", sets: 1, seconds: [300, 600], rest: 0, progress: "none", cue: "Truly easy, then night stretches." },
    ],
  },
  {
    id: "aerobic", title: "Easy aerobic run", focus: "aerobic", minutes: 35,
    why: "Most endurance training should feel easy. It builds the base that lets you recover between sprints and between sessions.",
    warmUp: "Start walking for 2 minutes, then settle into the run.",
    exercises: [
      { name: "Easy run", sets: 1, seconds: [1200, 2700], rest: 0, progress: "hold", cue: "Conversation pace: you could talk in full sentences. Slow down if not.", harder: "Add 5 minutes a week, no more than 10% at a time." },
      { name: "Strides", sets: 4, reps: [1, 1], rest: 60, progress: "none", cue: "80 m smooth and fast, not a sprint. Walk back." },
    ],
  },
  {
    id: "minimum", title: "Minimum dose · exam weeks", focus: "minimum", minutes: 20,
    why: "In exam weeks keep strength and habits ticking over: about a third of normal volume holds most of your fitness for several weeks.",
    warmUp: "2 min: skipping on the spot, 10 leg swings each way, 10 squats.",
    exercises: [
      { name: "Bulgarian split squats", sets: 2, reps: [8, 12], perSide: true, rest: 60, progress: "reps", cue: "Rear foot on a chair, lower under control.", harder: "Wear a loaded backpack." },
      { name: "Push-ups", sets: 2, reps: [8, 20], rest: 60, progress: "reps", cue: "Body in one line.", harder: "Raise your feet on a chair." },
      { name: "Inverted rows", sets: 2, reps: [8, 15], rest: 60, progress: "reps", cue: "Under a sturdy table, pull the chest to the edge.", harder: "Raise your feet on a chair." },
      { name: "Nordic hamstring curls", sets: 1, reps: [3, 6], rest: 60, progress: "reps", cue: "Lower as slowly as you can." },
      { name: "Plank", sets: 2, seconds: [30, 90], rest: 45, progress: "hold", cue: "Squeeze glutes, ribs down." },
    ],
  },
];

export const session = (id: string) => SESSIONS.find((s) => s.id === id);

/* ---------- the week ---------- */

export type PlanMode = "normal" | "exam";

/**
 * The order sessions come round in a week (Monday to Sunday), around football.
 * Normal: two strength, one speed, one intervals and one easy run.
 * Exam weeks: two minimum-dose sessions and one easy run.
 */
export const ROTATION: Record<PlanMode, readonly string[]> = {
  normal: ["strength-a", "speed", "aerobic", "strength-b", "engine"],
  exam: ["minimum", "aerobic", "minimum"],
};

const HARD: ReadonlySet<Focus> = new Set(["strength", "speed", "engine", "minimum"]);

const sameTitle = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** The session a logged workout came from, by title, or undefined. */
export const sessionOf = (w: Pick<Workout, "title">) => SESSIONS.find((s) => sameTitle(s.title, w.title));

function mondayOf(day: string): string {
  const dow = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(day, -dow);
}

export interface WeekPlan {
  mode: PlanMode;
  /** Each session in the week's rotation with whether it is done this week; a session can appear twice. */
  slots: { session: Session; done: boolean }[];
  /** The suggested session for today, or null once the week is done or today should be rest. */
  next: Session | null;
  /** Why `next` is what it is, in plain words. */
  reason: string;
}

/**
 * This week's plan and today's suggestion. `matchDays` are London days with a
 * football match (from the match log). Speed is never suggested the day after
 * a match or a hard session, since it needs fresh legs; on a match day nothing
 * is suggested.
 */
export function weekPlan(workouts: readonly Workout[], today: string, mode: PlanMode = "normal", matchDays: readonly string[] = []): WeekPlan {
  const monday = mondayOf(today);
  const thisWeek = workouts.filter((w) => { const d = dayKey(w.at); return d >= monday && d <= today; });
  const used = new Set<string>();
  const slots = ROTATION[mode].map((id) => {
    const s = session(id)!;
    const hit = thisWeek.find((w) => !used.has(w.id) && sameTitle(w.title, s.title));
    if (hit) used.add(hit.id);
    return { session: s, done: !!hit };
  });
  const base = { mode, slots };
  if (matchDays.includes(today)) return { ...base, next: null, reason: "Match day: that is today's session." };
  if (thisWeek.some((w) => dayKey(w.at) === today && sessionOf(w))) return { ...base, next: null, reason: "Today's session is done. Recover well." };
  const yesterday = addDays(today, -1);
  const hardYesterday = matchDays.includes(yesterday) || workouts.some((w) => dayKey(w.at) === yesterday && HARD.has(sessionOf(w)?.focus ?? "aerobic"));
  const open = slots.filter((s) => !s.done).map((s) => s.session);
  if (!open.length) return { ...base, next: null, reason: "Every session this week is done. Rest or play." };
  const pick = hardYesterday ? open.find((s) => s.focus !== "speed") ?? null : open[0]!;
  if (!pick) return { ...base, next: null, reason: "Speed needs fresh legs: rest today and sprint tomorrow." };
  const reason = hardYesterday && pick !== open[0] ? `Yesterday was hard, so ${open[0]!.title.toLowerCase()} waits for fresh legs.` : "Next in this week's rotation.";
  return { ...base, next: pick, reason };
}

/* ---------- targets (double progression) ---------- */

export interface Target {
  /** Sets to do. */
  sets: number;
  /** The plain target line shown beside the exercise. */
  text: string;
  /** True when the top of the range was reached on every set last time. */
  levelUp: boolean;
}

const range = (r: readonly [number, number], unit: string) => (r[0] === r[1] ? `${r[0]}${unit}` : `${r[0]}–${r[1]}${unit}`);
const plan = (ex: PlanExercise) => {
  const side = ex.perSide ? " each side" : "";
  if (ex.reps) return `${ex.sets} × ${range(ex.reps, ex.reps[1] === 1 ? " rep" : " reps")}${side}`;
  return `${ex.sets} × ${range(ex.seconds ?? [0, 0], " s")}${side}`;
};
const amount = (s: WorkoutSet, hold: boolean) => (hold ? s.seconds ?? 0 : s.reps);

/**
 * What to aim for today, from the last time this exercise was logged before
 * `before`. Reps and holds: once every planned set reaches the top of the
 * range, make it harder; otherwise beat the weakest set by one rep (or 5 s).
 * Sets: add one set when every set was done last time, up to `maxSets`.
 */
export function targetFor(ex: PlanExercise, workouts: readonly Workout[], before = Infinity): Target {
  const last = lastNumbers(workouts, ex.name, before);
  const rest = ex.rest ? ` · rest ${ex.rest >= 60 && ex.rest % 60 === 0 ? ex.rest / 60 + " min" : ex.rest + " s"}` : "";
  if (!last || ex.progress === "none") return { sets: ex.sets, text: `${plan(ex)}${rest}${last && ex.progress === "none" ? " · quality over numbers" : ""}`, levelUp: false };
  if (ex.progress === "sets") {
    const max = ex.maxSets ?? ex.sets;
    const sets = Math.min(max, Math.max(ex.sets, last.sets.length + 1));
    const levelUp = last.sets.length >= max;
    const text = levelUp ? `${max} sets done last time. ${ex.harder ?? "Keep it."}` : `${sets} × ${range(ex.seconds ?? ex.reps ?? [0, 0], ex.seconds ? " s" : " reps")} (last time ${last.sets.length})${rest}`;
    return { sets, text, levelUp };
  }
  const hold = ex.progress === "hold";
  const [, top] = (hold ? ex.seconds : ex.reps) ?? [0, 0];
  const done = last.sets.slice(0, ex.sets).map((s) => amount(s, hold));
  const levelUp = done.length >= ex.sets && done.every((v) => v >= top);
  const unit = hold ? " s" : " reps";
  if (levelUp) return { sets: ex.sets, text: `Top of the range last time. ${ex.harder ?? `Aim past ${top}${unit}.`}${rest}`, levelUp };
  const weakest = Math.min(...done);
  const step = hold ? 5 : 1;
  const aim = done.length < ex.sets ? `${ex.sets} full sets` : `${Math.min(top, weakest + step)}${unit} on every set`;
  return { sets: ex.sets, text: `${plan(ex)} · last ${done.join("/")} · aim ${aim}${rest}`, levelUp };
}

/* ---------- stretch presets ---------- */

/**
 * Hybrid stretch presets (R11): dynamic mobility in the morning, since long
 * static holds before sprinting can blunt speed; slow static holds and
 * breathing at night, aimed at the hips, hamstrings, calves and groin that
 * running and football load.
 */
export const HYBRID_STRETCHES: Record<StretchKind, readonly Move[]> = {
  morning: [
    { name: "Cat-cow", seconds: 45 },
    { name: "World's greatest stretch left", seconds: 40 },
    { name: "World's greatest stretch right", seconds: 40 },
    { name: "Ankle rocks left", seconds: 30 },
    { name: "Ankle rocks right", seconds: 30 },
    { name: "Leg swings left", seconds: 30 },
    { name: "Leg swings right", seconds: 30 },
    { name: "Hip circles", seconds: 40 },
    { name: "Reverse lunges", seconds: 45 },
    { name: "Calf raises", seconds: 40 },
    { name: "Downward dog", seconds: 40 },
    { name: "High knee march", seconds: 40 },
  ],
  night: [
    { name: "Hip flexor stretch left", seconds: 60 },
    { name: "Hip flexor stretch right", seconds: 60 },
    { name: "Lying hamstring left", seconds: 60 },
    { name: "Lying hamstring right", seconds: 60 },
    { name: "Calf stretch left", seconds: 45 },
    { name: "Calf stretch right", seconds: 45 },
    { name: "Butterfly", seconds: 60 },
    { name: "Figure-four stretch left", seconds: 60 },
    { name: "Figure-four stretch right", seconds: 60 },
    { name: "Thread the needle left", seconds: 45 },
    { name: "Thread the needle right", seconds: 45 },
    { name: "Legs up the wall", seconds: 120 },
  ],
};
