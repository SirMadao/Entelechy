/**
 * Training plans for a hybrid athlete who is also a student (D-063, D-070,
 * research/R11-hybrid-athlete.md). D-070 pins the sessions to Dan's week:
 * college 09:00 to 16:00 (Monday ends 13:30), work on Saturday, football on
 * Sunday afternoon. Dan's own routine (screenshots, 22 December) wakes at
 * 05:45 with training at 06:05: 20 minutes Monday to Wednesday, about 55 on
 * Thursday and Friday when lessons start late, a run after Saturday work.
 *
 * Sessions are templates for the workout log: starting one fills the workout form with its exercises, and each exercise
 * shows a target worked out from Dan's last numbers (double progression).
 * Nothing new is stored: a workout logged from a session carries the
 * session's title, which is how the week's rotation knows what is done.
 *
 * Everything is bodyweight or uses things at home: resistance bands, a foam
 * roller, a sturdy table for rows, two chairs for dips, a door for pull-ups,
 * a step, a wall, open space or a park for running.
 */
import { addDays } from "./chronos";
import { dayKey } from "./day";
import { lastNumbers, type Workout, type WorkoutSet } from "./athlete";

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

/** "upper" and "prevention" leave the legs fresh, so speed may follow them. */
export type Focus = "strength" | "upper" | "prevention" | "speed" | "engine" | "aerobic" | "minimum" | "recovery";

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

const DOOR_PULLUP = "On a door: a solid interior door, open and wedged with a doorstop on both sides so it cannot swing, a folded towel over the top edge, hands near the hinge side. Full hang to chin over the top. If the door creaks or moves, stop and do rows instead.";
const PREVENTION_WHY = "Nordics and Copenhagens are the two best-evidenced injury-prevention exercises in football.";

export const SESSIONS: readonly Session[] = [
  {
    id: "prevention", title: "Football armour · hips, groin and hamstrings", focus: "prevention", minutes: 20,
    why: PREVENTION_WHY + " Light enough for the morning after football, and it builds the adductors and hamstrings that take the most strain.",
    warmUp: "Your morning stretch is the warm-up. Pair exercises 1+2, 3+4 and 5+6.",
    exercises: [
      { name: "Nordic hamstring curls", sets: 2, reps: [3, 6], rest: 60, progress: "reps", cue: "Feet anchored under a sofa. Lower as slowly as you can, catch yourself with your hands.", harder: "Pause halfway down for 2 seconds." },
      { name: "Copenhagen plank", sets: 2, seconds: [15, 30], perSide: true, rest: 45, progress: "hold", cue: "Top leg on a chair, hips lifted in a straight line. Start with the knee on the chair.", harder: "Move the chair to the ankle instead of the knee." },
      { name: "Cossack squats", sets: 2, reps: [6, 10], perSide: true, rest: 45, progress: "reps", cue: "Wide stance, sit into one hip with the other leg straight. Strength through the full range of the groin.", harder: "Hold a loaded backpack at your chest." },
      { name: "Banded lateral walks", sets: 2, reps: [10, 15], perSide: true, rest: 30, progress: "reps", cue: "Band above the knees, half squat, step sideways without letting the knees cave. Works the glute that keeps your knee stable.", harder: "Use a stronger band, or move it to the ankles." },
      { name: "Tibialis raises", sets: 2, reps: [15, 25], rest: 30, progress: "reps", cue: "Back against a wall, heels forward, lift your toes as high as you can. Shins and knees.", harder: "Step the heels further from the wall." },
      { name: "Dead bugs", sets: 2, reps: [8, 12], rest: 30, progress: "reps", cue: "Lower back pressed down, opposite arm and leg reach out slowly.", harder: "Hold the far position for 2 seconds." },
    ],
  },
  {
    id: "upper", title: "Upper body A · push and pull", focus: "upper", minutes: 20,
    why: "Builds chest, shoulders, back and arms for shielding the ball and sprint arm drive, without tiring the legs before speed day. Finish each set 1 to 2 reps short of failure.",
    warmUp: "Your morning stretch, then 10 arm circles each way and 10 push-ups at half effort. Pair exercises 1+2 and 3+4.",
    exercises: [
      { name: "Push-ups", sets: 3, reps: [8, 20], rest: 60, progress: "reps", cue: "Body in one line, chest to a fist's height off the floor, 2 seconds down.", harder: "Raise your feet on a chair." },
      { name: "Pull-ups", sets: 3, reps: [3, 10], rest: 60, progress: "reps", cue: DOOR_PULLUP, harder: "Take 3 seconds to lower." },
      { name: "Pike push-ups", sets: 2, reps: [6, 12], rest: 60, progress: "reps", cue: "Hips high, lower the head between the hands. Shoulders.", harder: "Raise your feet on a chair." },
      { name: "Band pull-aparts", sets: 2, reps: [15, 25], rest: 45, progress: "reps", cue: "Arms straight at shoulder height, pull the band to your chest, squeeze the shoulder blades. Posture and healthy shoulders.", harder: "Use a stronger band, or hold the band narrower." },
    ],
  },
  {
    id: "speed", title: "Speed and power", focus: "speed", minutes: 20,
    why: "Speed is trained fresh and with full rest. Done tired it turns into conditioning and teaches you to run slowly. Jumps build springy tendons for sprinting and heading.",
    warmUp: "Your morning stretch, then 3 min easy jog, A-skips, high knees and 3 build-up runs at 60, 75 and 90%. Never sprint cold at 6 am. Flat, lit ground only.",
    exercises: [
      { name: "Pogo jumps", sets: 2, reps: [15, 20], rest: 45, progress: "reps", cue: "Stiff ankles, quick contacts, barely bend the knees." },
      { name: "Broad jumps", sets: 3, reps: [3, 3], rest: 60, progress: "none", cue: "Swing the arms, jump far, stick the landing for 2 seconds with knees over toes." },
      { name: "Lateral bounds", sets: 2, reps: [4, 6], perSide: true, rest: 45, progress: "reps", cue: "Push sideways off one leg, land on the other and hold. Trains the cut and the knee that takes it." },
      { name: "Acceleration sprints 20 m", sets: 5, reps: [1, 1], rest: 75, progress: "none", cue: "Start from a split stance. Walk back to recover: every rep at full speed. Stop if a rep feels slower." },
    ],
  },
  {
    id: "strength-a", title: "Legs · strength, knees and hips", focus: "strength", minutes: 50,
    why: "The main leg day: single-leg strength and size for sprinting, shooting and tackling, with the knee, hip and hamstring work that keeps footballers and runners healthy. Finish each set 1 to 2 reps short of failure.",
    warmUp: "Your morning stretch, then 3 min skipping and 10 bodyweight split squats each side. Pair exercises 1+2, 3+4, 5+6 and 7+8.",
    exercises: [
      { name: "Bulgarian split squats", sets: 4, reps: [8, 12], perSide: true, rest: 75, progress: "reps", cue: "Rear foot on a chair. Lower under control until the back knee nearly touches, knee tracking over the toes.", harder: "Wear a loaded backpack or take 3 seconds to lower." },
      { name: "Single-leg Romanian deadlift", sets: 3, reps: [8, 12], perSide: true, rest: 60, progress: "reps", cue: "Hinge at the hip with a soft knee. Hips stay square.", harder: "Hold a loaded backpack." },
      { name: "Hip thrusts", sets: 3, reps: [10, 15], rest: 60, progress: "reps", cue: "Shoulders on the sofa, drive the hips up and squeeze for a second at the top.", harder: "Do them on one leg." },
      { name: "Step-ups", sets: 3, reps: [8, 12], perSide: true, rest: 60, progress: "reps", cue: "A knee-high step or sturdy chair. Drive through the top foot, do not push off the bottom one.", harder: "Wear a loaded backpack." },
      { name: "Reverse Nordics", sets: 2, reps: [5, 10], rest: 60, progress: "reps", cue: "Kneel tall on a cushion, lean back in a straight line from knees to head as far as you control, then return. Quads and knee tendons.", harder: "Lean further, or pause at the bottom." },
      { name: "Nordic hamstring curls", sets: 2, reps: [3, 6], rest: 60, progress: "reps", cue: "Feet anchored under a sofa. Lower as slowly as you can.", harder: "Pause halfway down for 2 seconds." },
      { name: "Single-leg calf raises", sets: 3, reps: [12, 20], perSide: true, rest: 45, progress: "reps", cue: "On a step, full range: heel below the step to tiptoe. Achilles and calves for running.", harder: "Hold a loaded backpack." },
      { name: "Wall sit", sets: 2, seconds: [30, 60], rest: 45, progress: "hold", cue: "Thighs level, back flat on the wall: strong knees for landing.", harder: "Lift one heel, or hold a loaded backpack." },
    ],
  },
  {
    id: "strength-b", title: "Upper body B · strength, size and groin", focus: "strength", minutes: 50,
    why: "The main upper-body day for muscle and strength, plus the second weekly groin and core session. Finish each set 1 to 2 reps short of failure.",
    warmUp: "Your morning stretch, then 10 arm circles, 5 slow inverted rows and 10 push-ups at half effort. Pair exercises 1+2, 3+4, 5+6 and 7+8.",
    exercises: [
      { name: "Pull-ups", sets: 4, reps: [3, 10], rest: 75, progress: "reps", cue: DOOR_PULLUP, harder: "Take 3 seconds to lower." },
      { name: "Push-ups", sets: 4, reps: [8, 20], rest: 75, progress: "reps", cue: "Feet on a chair once 20 is easy. 2 seconds down.", harder: "Raise your feet on a chair, or wear a loaded backpack." },
      { name: "Inverted rows", sets: 3, reps: [8, 15], rest: 60, progress: "reps", cue: "Under a sturdy table, body straight, pull the chest to the edge.", harder: "Raise your feet on a chair." },
      { name: "Dips", sets: 3, reps: [5, 12], rest: 60, progress: "reps", cue: "Between two sturdy chairs, shoulders down, elbows back.", harder: "Take 3 seconds to lower." },
      { name: "Pike push-ups", sets: 3, reps: [6, 12], rest: 60, progress: "reps", cue: "Hips high, lower the head between the hands.", harder: "Raise your feet on a chair." },
      { name: "Copenhagen plank", sets: 2, seconds: [15, 30], perSide: true, rest: 45, progress: "hold", cue: "Top leg on a chair, hips lifted in a straight line.", harder: "Move the chair to the ankle instead of the knee." },
      { name: "Side plank", sets: 2, seconds: [30, 45], perSide: true, rest: 30, progress: "hold", cue: "Hips high, body in one line.", harder: "Lift the top leg." },
      { name: "Banded face pulls", sets: 2, reps: [12, 20], rest: 30, progress: "reps", cue: "Band anchored at head height in a door, pull to your forehead with elbows high. Shoulders and upper back.", harder: "Use a stronger band." },
    ],
  },
  {
    id: "recovery", title: "Recovery · foam roller and mobility", focus: "recovery", minutes: 25,
    why: "Easy, never painful: foam rolling and gentle mobility ease soreness and make you feel looser for the week ahead. Breathe slowly and roll at about 6 out of 10.",
    warmUp: "None needed. Do it after football and lunch, on a mat.",
    exercises: [
      { name: "Foam roll calves", sets: 2, seconds: [45, 60], rest: 0, progress: "none", cue: "One leg at a time, slow passes ankle to knee. Pause on tight spots for a few breaths. Log one set per leg." },
      { name: "Foam roll quads", sets: 2, seconds: [45, 60], rest: 0, progress: "none", cue: "Face down, roller under the thighs, hip to just above the knee. Log one set per leg." },
      { name: "Foam roll hamstrings", sets: 2, seconds: [45, 60], rest: 0, progress: "none", cue: "Seated on the roller, slow passes from knee to seat. Log one set per leg." },
      { name: "Foam roll adductors", sets: 2, seconds: [45, 60], rest: 0, progress: "none", cue: "Face down, one knee out to the side over the roller, roll the inner thigh. Log one set per leg." },
      { name: "Foam roll glutes", sets: 2, seconds: [45, 60], rest: 0, progress: "none", cue: "Sit on the roller with one ankle over the other knee, lean into that side. Log one set per side." },
      { name: "Foam roll upper back", sets: 1, seconds: [60, 90], rest: 0, progress: "none", cue: "Roller across the shoulder blades, hands behind the head, gently arch over it. Never roll the lower back." },
      { name: "Banded hamstring stretch", sets: 2, seconds: [45, 60], rest: 0, progress: "none", cue: "Lying down, band round one foot, raise the straight leg until you feel a gentle stretch. Log one set per leg." },
      { name: "90/90 hip switches", sets: 2, reps: [6, 10], rest: 30, progress: "none", cue: "Seated, both knees bent at 90 degrees to one side, rotate them slowly to the other side. Hips loosen up." },
      { name: "Box breathing", sets: 1, seconds: [120, 180], rest: 0, progress: "none", cue: "Lie down, breathe in 4 s, hold 4 s, out 4 s, hold 4 s. Switches the body into recovery." },
    ],
  },
  {
    id: "engine", title: "Engine · intervals", focus: "engine", minutes: 25,
    why: "Repeated hard efforts are what football asks for. Your two football sessions already give you this in term time, so use it in the holidays or in place of a missed football week.",
    warmUp: "Your morning stretch, then 5 min easy jog with 3 build-up runs.",
    exercises: [
      { name: "Hard intervals 60 s", sets: 6, maxSets: 10, seconds: [60, 60], rest: 60, progress: "sets", cue: "Hard but even: the last rep as fast as the first. Walk or jog the 60 s between.", harder: "Make the efforts 90 s with 60 s between." },
      { name: "Easy cool-down jog", sets: 1, seconds: [180, 300], rest: 0, progress: "none", cue: "Truly easy." },
    ],
  },
  {
    id: "aerobic", title: "Easy aerobic run", focus: "aerobic", minutes: 30,
    why: "Most endurance training should feel easy. It builds the base that lets you recover between sprints and between sessions.",
    warmUp: "After work: walk for 2 minutes, then settle into the run.",
    exercises: [
      { name: "Easy run", sets: 1, seconds: [1200, 2100], rest: 0, progress: "hold", cue: "Conversation pace: you could talk in full sentences. Slow down if not. Football is tomorrow, so keep it easy.", harder: "Add 5 minutes, up to 45, or a second easy run in the holidays." },
      { name: "Strides", sets: 4, reps: [1, 1], rest: 45, progress: "none", cue: "80 m smooth and fast, not a sprint. Walk back." },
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

/** One day of Dan's week: a session at a time, football, or rest. `dow` is 0 for Monday. */
export interface PlanDay {
  dow: number;
  kind: "session" | "football" | "rest";
  session?: string;
  /** When in the day, in plain words. */
  when: string;
  note: string;
}

const day = (dow: number, kind: PlanDay["kind"], when: string, note: string, session?: string): PlanDay => ({ dow, kind, when, note, ...(session ? { session } : {}) });

/**
 * Dan's week (D-070), from his own routine (22 December) and Google
 * Calendar: up at 05:45, morning stretch at 05:50 and training at 06:05,
 * college from 09:00 (11:45 on Thursday, 13:40 on Friday), work on Saturday,
 * football on Monday at 15:45 and Sunday at 10:15. Legs-hard and legs-easy
 * days alternate, speed comes after two legs-easy days, and Saturday stays
 * easy before Sunday football. Football Indoor Mastery stays straight after
 * each morning session.
 */
export const SCHEDULE: Record<PlanMode, readonly PlanDay[]> = {
  normal: [
    day(0, "session", "06:05–06:25", "Light after Sunday's football. Your football session is at 15:45.", "prevention"),
    day(1, "session", "06:05–06:25", "Upper body only, so your legs are fresh for speed tomorrow.", "upper"),
    day(2, "session", "06:05–06:25", "Fresh legs: sprint after your morning stretch.", "speed"),
    day(3, "session", "06:05–07:00", "Lessons start at 11:45, so this is a long one.", "strength-a"),
    day(4, "session", "06:05–07:00", "Lessons start at 13:40: pull, hips, knees and ankles.", "strength-b"),
    day(5, "session", "15:45, after work", "Easy only: football is tomorrow.", "aerobic"),
    day(6, "football", "Football 10:15, recovery 16:00", "Football in the morning, then the recovery routine after church.", "recovery"),
  ],
  exam: [
    day(0, "session", "06:05–06:25", "Keeps the injury-prevention work going.", "prevention"),
    day(1, "rest", "Revision", "Rest. Morning and night stretches still count."),
    day(2, "rest", "Revision", "Rest."),
    day(3, "session", "06:05–06:25", "A 20-minute strength top-up.", "minimum"),
    day(4, "rest", "Revision", "Rest."),
    day(5, "session", "15:45, after work", "A run clears your head before a study day.", "aerobic"),
    day(6, "football", "Football 10:15, recovery 16:00", "Football is optional in exam weeks. Recovery after church.", "recovery"),
  ],
};

/** For tests and older callers: the sessions of a week in order. */
export const ROTATION: Record<PlanMode, readonly string[]> = {
  normal: SCHEDULE.normal.flatMap((d) => (d.session ? [d.session] : [])),
  exam: SCHEDULE.exam.flatMap((d) => (d.session ? [d.session] : [])),
};

/** Sessions that tire the legs: speed never follows one. */
const HARD: ReadonlySet<Focus> = new Set(["strength", "speed", "engine", "minimum"]);

const sameTitle = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** The session a logged workout came from, by title, or undefined. */
export const sessionOf = (w: Pick<Workout, "title">) => SESSIONS.find((s) => sameTitle(s.title, w.title));

const dowOf = (d: string) => (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7;

export type SlotState = "done" | "missed" | "today" | "later";

export interface WeekPlan {
  mode: PlanMode;
  /** Monday to Sunday. A session counts as done if it was logged any day this week, so swaps are fine. */
  days: (PlanDay & { session?: string; state: SlotState; done: boolean })[];
  /** The sessions of the week with whether each is done; kept for the Cockpit and tests. */
  slots: { session: Session; done: boolean }[];
  /** Today's session, or null on a rest day, a football day, or once it is done. */
  next: Session | null;
  /** Why `next` is what it is, in plain words. */
  reason: string;
}

/**
 * This week's plan and today's session. `matchDays` are London days with a
 * football match (from the match log). Speed is moved to tomorrow if
 * yesterday was a match or a hard session, since sprints need fresh legs.
 */
export function weekPlan(workouts: readonly Workout[], today: string, mode: PlanMode = "normal", matchDays: readonly string[] = []): WeekPlan {
  const monday = addDays(today, -dowOf(today));
  const sunday = addDays(monday, 6);
  const thisWeek = workouts.filter((w) => { const d = dayKey(w.at); return d >= monday && d <= sunday; });
  const used = new Set<string>();
  const todayDow = dowOf(today);
  const days = SCHEDULE[mode].map((d) => {
    let done = false;
    if (d.session) {
      const s = session(d.session)!;
      const hit = thisWeek.find((w) => !used.has(w.id) && sameTitle(w.title, s.title));
      if (hit) { used.add(hit.id); done = true; }
    } else if (d.kind === "football") {
      done = matchDays.includes(addDays(monday, d.dow));
    }
    const state: SlotState = done ? "done" : d.dow < todayDow ? (d.kind === "rest" ? "done" : "missed") : d.dow === todayDow ? "today" : "later";
    return { ...d, state, done };
  });
  const slots = days.filter((d) => d.session).map((d) => ({ session: session(d.session!)!, done: d.done }));
  const base = { mode, days, slots };
  const plan = days[todayDow]!;
  const missed = days.filter((d) => d.state === "missed" && d.session).map((d) => session(d.session!)!.title);
  const catchUp = missed.length ? ` Missed ${missed.join(" and ")}: swap it in on a free morning, or let it go.` : "";
  const footballDay = matchDays.includes(today) || plan.kind === "football";
  if (footballDay && (!plan.session || plan.done)) return { ...base, next: null, reason: "Football today: that is the session. Night stretch after." };
  if (footballDay && plan.session) return { ...base, next: session(plan.session)!, reason: `${plan.when}. ${plan.note}` };
  if (thisWeek.some((w) => dayKey(w.at) === today && sessionOf(w))) return { ...base, next: null, reason: "Today's session is done. Recover well." };
  if (plan.kind === "rest" || !plan.session) return { ...base, next: null, reason: `${plan.note}${catchUp}` };
  const s = session(plan.session)!;
  if (plan.done) return { ...base, next: null, reason: `${s.title} is already done this week.${catchUp}` };
  const yesterday = addDays(today, -1);
  const hardYesterday = matchDays.includes(yesterday) || workouts.some((w) => dayKey(w.at) === yesterday && HARD.has(sessionOf(w)?.focus ?? "aerobic"));
  if (s.focus === "speed" && hardYesterday) {
    const easy = session("aerobic")!;
    return { ...base, next: easy, reason: "Yesterday was hard, so run easy today and do speed tomorrow." };
  }
  return { ...base, next: s, reason: `${plan.when}. ${plan.note}${catchUp}` };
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
