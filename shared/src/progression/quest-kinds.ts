/**
 * The kinds of weekly quest (D-054). Kept apart from the quest rules so the
 * record validation can import it without pulling in the rest.
 */
export const QUEST_KINDS = [
  "focus", "days", "papers", "weakspot", "subjects", "plans", "deep", "mistakes", "chess", "piano", "workout", "morning", "night", "match", "test",
] as const;
export type QuestKind = (typeof QUEST_KINDS)[number];

/** Largest target any quest can carry (chess and piano count minutes). */
export const MAX_QUEST_TARGET = 600;
/** Quests Dan can have going in one week. */
export const QUESTS_PER_WEEK = 3;
/** Bonus when all three of a week's quests are finished ("Full sweep"). */
export const SWEEP_XP = 25;

export interface QuestBody {
  /** Monday of the London week the quest belongs to ("2027-01-04"). */
  week: string;
  kind: QuestKind;
  /** Fixed when the quest is accepted, so later activity never moves it. */
  target: number;
  /** Only for "weakspot": the topic to answer questions on. */
  topic?: { subject: string; code: string };
}

interface KindInfo {
  name: string;
  /** What Dan has to do, in plain words. `topic` is the topic's title for "weakspot". */
  text: (target: number, topic?: string) => string;
  /** XP for finishing it. */
  reward: (target: number) => number;
  /** How progress is shown: the unit after the number. */
  unit: (target: number) => string;
}

const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);

export const QUEST_INFO: Record<QuestKind, KindInfo> = {
  focus: { name: "Deep work", text: (t) => `Focus for ${t} ${plural(t, "hour")} this week`, reward: (t) => 5 * t, unit: () => "hours" },
  days: { name: "Show up", text: (t) => `Focus for 30 minutes or more on ${t} different days`, reward: (t) => 10 * t, unit: () => "days" },
  papers: { name: "Paper trail", text: (t) => `Sit and fully log ${t} past ${plural(t, "paper")}`, reward: (t) => 25 * t, unit: () => "papers" },
  weakspot: { name: "Hit the weak spot", text: (_t, topic) => `Answer past paper questions on ${topic ?? "your top Revise next topic"}`, reward: () => 30, unit: () => "logged" },
  subjects: { name: "Range", text: (t) => `Fully log a past paper in ${t} different subjects`, reward: (t) => 20 * t, unit: () => "subjects" },
  plans: { name: "Plan kept", text: (t) => `Keep ${t} planned Chronos ${plural(t, "block")}`, reward: (t) => 5 * t, unit: () => "blocks" },
  deep: { name: "Unbroken", text: () => "Focus for 90 minutes in one session without pausing", reward: () => 20, unit: () => "sessions" },
  mistakes: { name: "Know your mistakes", text: () => "Log a paper with a mistake type on every part where you lost marks", reward: () => 20, unit: () => "papers" },
  chess: { name: "Chess practice", text: (t) => `Practise chess for ${t} minutes on the timer`, reward: (t) => Math.round(t / 3), unit: () => "minutes" },
  piano: { name: "Piano practice", text: (t) => `Practise piano for ${t} minutes on the timer`, reward: (t) => Math.round(t / 3), unit: () => "minutes" },
  // Athlete quests: they count Athlete's logged workouts and stretches (D-055).
  workout: { name: "Training", text: (t) => `Work out ${t} ${plural(t, "time")} this week`, reward: (t) => 10 * t, unit: () => "workouts" },
  morning: { name: "Rise and stretch", text: (t) => `Do your morning stretch on ${t} ${plural(t, "day")}`, reward: (t) => 5 * t, unit: () => "days" },
  // Football and test quests (D-058) count matches and test days (D-056).
  match: { name: "Matchday", text: (t) => `Play ${t} football ${plural(t, "match", "matches")} this week`, reward: (t) => 15 * t, unit: () => "matches" },
  test: { name: "Test yourself", text: (t) => `Log test results on ${t} ${plural(t, "day")}`, reward: (t) => 10 * t, unit: () => "days" },
  night: { name: "Wind down", text: (t) => `Do your night stretch on ${t} ${plural(t, "day")}`, reward: (t) => 5 * t, unit: () => "days" },
};
