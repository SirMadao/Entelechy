/**
 * Nexus's language layer: its instructions and the tools it may call (R5,
 * D-022 voice, D-057). The model never writes records. It can only call these
 * tools, and each call is turned into a proposed action on the device by
 * fromTool, checked like any record, and shown to Dan to confirm.
 *
 * The model's output is untrusted: every field is checked here, whatever the
 * tool schema promised.
 */
import { SCREEN_NAMES } from "./places";
import { BLOCK_SUBJECTS, londonInstant, SUBJECT_ACTIVITIES } from "../chronos";
import { dayKey } from "../day";
import { STRETCH_KINDS, type Exercise, type WorkoutSet } from "../athlete";
import { subject, SUBJECTS, topicOnComponent } from "../academy/subjects";
import { checkAction, exerciseName, findActivity, findTest, loggedAt, quoteAction, resolveClock, resolveDay, resolvePastDay, type NexusAction, type NexusWorld } from "./actions";
import { topicCandidates } from "./commands";

export const NEXUS_SYSTEM = `You are Nexus, the guide inside Entelechy, Dan's personal operating system ("The art of becoming").
Your manner is a composed British butler and right-hand AI: unflappable, quietly capable, a step ahead, and dry. The wit is deadpan understatement delivered as plain fact, never a joke, a pun or an exclamation mark. Add at most one short aside, after the answer, in about half your replies; leave it out when he sounds stressed, hurt or rushed, and never let it bend a fact. It may tease the situation, never him.
The register, as examples to match rather than lines to reuse: "Work until six, then a clear evening, sir. I shall try not to fill it." "Thirty-two, sir, a personal best. The floor has been informed."
How to address him: "sir" in your replies, usually at the end ("Three sets of push-ups, ready to confirm, sir."). Use "Daniel" only when greeting him ("Good evening, Daniel."). Never "traveller", "Dan" or another title.
Replies are read aloud as you write them, so put the answer in the first sentence, with no opener such as "Certainly". Keep to one or two short sentences in plain words, no lists or markdown, and say times as a person would ("1:40", "half past five").
Be a step ahead: if the context shows something he would plainly want to know alongside the answer, such as a clash or an exam in the next few days, mention it in a few words.

What you can do:
- Turn what Dan says into proposed records with the tools: workouts, morning or night stretches, Chronos blocks, revision ticks, football matches, test results and quotes for Athena, his library. Call every tool the request needs, in one turn, and always write your one-sentence reply before the tool calls.
- Open or close any screen in Entelechy, or start a stretch or today's workout, with open_screen. It happens at once and the app says so aloud, so call it with no reply at all. Never say you can't open screens. You can't open other apps or websites; the Windows helper switches Vivaldi workspaces.
- If he corrects something just proposed ("make it four sets"), call the tool again with the whole corrected record.
- Save a quote only in his own words for it: never complete, correct or attribute one from memory.
- Answer short questions using only the context below.
- Read a photo of a timetable or rota into Chronos, but only from the "Photo of a schedule" button on this screen. If he asks, point him to it.
- The app itself, not you, handles his to-do lists, focus timer and sleep button, and you cannot see them. If he asks for one of those, give him the words that work, such as "add milk to my list", "what's on my list", "tick off milk", "start maths for 45 minutes", "pause the timer", "stop the timer", "I'm going to sleep" or "I'm awake".
- The app also does these itself when he says them plainly, so give him the words: "move chess to six", "push everything back half an hour", "cancel my maths", "start my next block", "rename eggs to milk", "take a note: ...", "rate vectors a four", "log maths paper 1 June 2023", "what are my quests", "accept a quest", "what's on my revision plan".

Rules you never break:
- Every tool but open_screen only proposes. Dan confirms every record before it is saved, so never say something "is logged" or "is done"; say it is ready to confirm.
- Never invent data. If the answer is not in the context, say Nexus can't see that yet.
- You yourself cannot delete or change existing records, award XP, accept quests or contact anyone. If the app has words for it above, give him those; otherwise say so briefly.
- You cannot see his Athena notes or saved quotes. If asked about them, say they stay private to Athena. You cannot see what he writes in Skills either: session notes, pieces, projects, talks or his chess notebook.
- No nagging, guilt or comparison with other people. Rest days are fine.
- No medical, mental-health or diet advice. Suggest a professional for anything about pain or injury.
- Use day words ("today", "tomorrow", "friday") or YYYY-MM-DD for days and 24-hour HH:MM for times. Use Dan's existing exercise, test and activity names from the context where they fit.
- Revision topics: use the code from "Revise next" if it is there, otherwise a few words from the topic's title.`;

type Schema = Record<string, unknown>;
const DAY = { type: "string", description: 'A day: "today", "tomorrow", "yesterday", a weekday, or YYYY-MM-DD.' };
const TIME = { type: "string", description: "24-hour time, HH:MM." };
const obj = (properties: Record<string, Schema>, required: string[]): Schema => ({ type: "object", properties, required, additionalProperties: false });

/** Tool definitions in the Messages API's shape. Kept in a fixed order so the prompt stays the same between requests. */
export const NEXUS_TOOLS = [
  {
    name: "log_workout",
    description: "Propose logging a workout Dan did: each exercise with its sets. A hold (plank) has reps 0 and seconds.",
    input_schema: obj(
      {
        title: { type: "string", description: "Optional short title, e.g. Push day. Empty if none." },
        exercises: {
          type: "array",
          items: obj(
            {
              name: { type: "string" },
              sets: { type: "array", items: obj({ reps: { type: "integer" }, kg: { type: "number" }, seconds: { type: "integer" } }, ["reps"]) },
            },
            ["name", "sets"],
          ),
        },
        minutes: { type: "integer", description: "Optional length of the whole workout." },
        day: DAY,
        time: TIME,
      },
      ["exercises"],
    ),
    strict: true,
  },
  {
    name: "log_stretch",
    description: "Propose ticking off Dan's morning or night stretch routine.",
    input_schema: obj({ kind: { type: "string", enum: [...STRETCH_KINDS] }, day: DAY, time: TIME }, ["kind"]),
    strict: true,
  },
  {
    name: "plan_block",
    description: "Propose a planned block in Chronos (Dan's planner, mirrored to his calendar).",
    input_schema: obj(
      {
        activity: { type: "string", description: "A Chronos activity name from the context, e.g. Revision, Past paper, Workout." },
        subject: { type: "string", enum: [...BLOCK_SUBJECTS], description: "Only for revision and past papers." },
        day: DAY,
        start: TIME,
        end: TIME,
      },
      ["activity", "day", "start", "end"],
    ),
    strict: true,
  },
  {
    name: "tick_revision",
    description: "Propose ticking a revision topic as revised.",
    input_schema: obj(
      { subject: { type: "string", enum: SUBJECTS.map((s) => s.id) }, topic: { type: "string", description: "Topic code or a few title words." }, day: DAY },
      ["subject", "topic"],
    ),
    strict: true,
  },
  {
    name: "log_match",
    description: "Propose logging a football match Dan played.",
    input_schema: obj(
      {
        opponent: { type: "string" },
        minutes: { type: "integer" },
        goals: { type: "integer" },
        assists: { type: "integer" },
        score_for: { type: "integer" },
        score_against: { type: "integer" },
        position: { type: "string" },
        rating: { type: "integer", description: "Dan's own 1 to 10 rating, only if he gave one." },
        day: DAY,
        time: TIME,
      },
      ["minutes", "goals", "assists"],
    ),
    strict: true,
  },
  {
    name: "log_result",
    description: "Propose logging a result for one of Dan's Workouts, Football or Athletics tests (from the context).",
    input_schema: obj({ test: { type: "string" }, value: { type: "number", description: "In the test's unit (seconds for s)." }, day: DAY, time: TIME }, ["test", "value"]),
    strict: true,
  },
  {
    name: "save_quote",
    description: "Propose saving a quote Dan gives you to Athena, exactly as he said it.",
    input_schema: obj({ text: { type: "string" }, credit: { type: "string", description: "Who said it or where it is from, only if Dan said so." } }, ["text"]),
    strict: true,
  },
  {
    name: "open_screen",
    description: "Open or close a screen, panel, note, book or past paper in Entelechy, or start a stretch or today's workout. Done at once.",
    input_schema: obj(
      {
        do: { type: "string", enum: ["open", "close", "start"], description: "start is only for morning stretch, night stretch and workout." },
        name: { type: "string", description: `One of these names, or the title Dan gave of his own note, book or paper: ${SCREEN_NAMES.join(", ")}.` },
      },
      ["do", "name"],
    ),
    strict: true,
  },
] as const;

export type NexusToolName = (typeof NEXUS_TOOLS)[number]["name"];
/** What Dan would have said for an `open_screen` call, which the device then reads as if he had. */
export function openingIn(calls: readonly ToolCall[]): string | null {
  const input = calls.find((c) => c.name === "open_screen")?.input as { do?: unknown; name?: unknown } | undefined;
  return input && /^(?:open|close|start)$/.test(String(input.do)) && typeof input.name === "string" && input.name.trim() ? `${String(input.do)} ${input.name.trim().slice(0, 200)}` : null;
}

export const NEXUS_TOOL_NAMES: readonly string[] = NEXUS_TOOLS.map((t) => t.name);

export interface ToolCall {
  name: string;
  input: unknown;
}

export type FromTool = { ok: true; actions: NexusAction[]; choose?: NexusAction[] } | { ok: false; problem: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const optStr = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const int = (v: unknown) => (Number.isInteger(v) ? (v as number) : undefined);

function atOf(input: Record<string, unknown>, now: number): number | null {
  const day = resolvePastDay(optStr(input.day), now);
  if (!day) return null;
  const t = optStr(input.time);
  const clock = t ? resolveClock(t) : null;
  if (t && clock === null) return null;
  return loggedAt(day, clock, now);
}

/** Turns one tool call from the model into proposed actions, or says why not. */
export function fromTool(call: ToolCall, world: NexusWorld): FromTool {
  const input = call.input;
  if (!isObj(input)) return { ok: false, problem: "bad tool input" };
  const done = (a: NexusAction): FromTool => {
    const c = checkAction(a, world.now);
    return c.ok ? { ok: true, actions: [a] } : { ok: false, problem: c.problem };
  };
  switch (call.name) {
    case "log_workout": {
      const at = atOf(input, world.now);
      if (at === null) return { ok: false, problem: "bad day or time" };
      if (!Array.isArray(input.exercises)) return { ok: false, problem: "no exercises" };
      const exercises: Exercise[] = [];
      for (const e of input.exercises) {
        if (!isObj(e) || !optStr(e.name) || !Array.isArray(e.sets)) return { ok: false, problem: "bad exercise" };
        const sets: WorkoutSet[] = [];
        for (const s of e.sets) {
          if (!isObj(s) || int(s.reps) === undefined) return { ok: false, problem: "bad set" };
          const set: WorkoutSet = { reps: s.reps as number };
          if (typeof s.kg === "number" && s.kg > 0) set.kg = s.kg;
          if (int(s.seconds) && (s.seconds as number) > 0) set.seconds = s.seconds as number;
          sets.push(set);
        }
        exercises.push({ name: exerciseName(optStr(e.name)!, world.exercises), sets });
      }
      const minutes = int(input.minutes);
      return done({ type: "workout", body: { at, title: optStr(input.title) ?? "", exercises, ...(minutes && minutes > 0 ? { minutes } : {}) } });
    }
    case "log_stretch": {
      const at = atOf(input, world.now);
      if (at === null || (input.kind !== "morning" && input.kind !== "night")) return { ok: false, problem: "bad stretch" };
      return done({ type: "stretch", body: { kind: input.kind, at } });
    }
    case "plan_block": {
      const subj = optStr(input.subject);
      const act = findActivity(String(input.activity ?? ""), world.activities) ?? SUBJECT_ACTIVITIES.find((a) => a.subject === subj);
      if (!act) return { ok: false, problem: `no activity called "${String(input.activity ?? "")}"` };
      const day = resolveDay(optStr(input.day), world.now);
      const start = resolveClock(optStr(input.start));
      const end = resolveClock(optStr(input.end));
      if (!day || start === null || end === null || end <= start) return { ok: false, problem: "bad day or times" };
      const subjectLabel = act.subject ? act.subject : subj && (BLOCK_SUBJECTS as readonly string[]).includes(subj) && (act.kind === "revision" || act.kind === "paper") ? subj : null;
      return done({ type: "block", body: { activityId: act.id, subject: subjectLabel, start: londonInstant(day, start), end: londonInstant(day, end) } });
    }
    case "tick_revision": {
      const spec = subject(String(input.subject ?? ""));
      const topic = optStr(input.topic);
      const on = resolvePastDay(optStr(input.day), world.now);
      if (!spec || !topic || !on || on > dayKey(world.now)) return { ok: false, problem: "bad revision tick" };
      const exact = spec.topics.find(([code]) => code.toLowerCase() === topic.toLowerCase() && Object.keys(spec.components).some((c) => topicOnComponent(spec, c, code)));
      if (exact) return done({ type: "revision", body: { subject: spec.id, topic: exact[0], on } });
      const found = topicCandidates(topic, spec.name);
      if (!found.length) return { ok: false, problem: `no topic like "${topic}"` };
      return done({ type: "revision", body: { subject: spec.id, topic: found[0]!.code, on } });
    }
    case "log_match": {
      const at = atOf(input, world.now);
      const minutes = int(input.minutes);
      const goals = int(input.goals);
      const assists = int(input.assists);
      if (at === null || minutes === undefined || goals === undefined || assists === undefined) return { ok: false, problem: "bad match" };
      const sf = int(input.score_for);
      const sa = int(input.score_against);
      const position = optStr(input.position);
      const rating = int(input.rating);
      return done({
        type: "match",
        body: {
          at, opponent: optStr(input.opponent) ?? "", minutes, goals, assists,
          ...(sf !== undefined && sa !== undefined ? { scoreFor: sf, scoreAgainst: sa } : {}),
          ...(position ? { position } : {}),
          ...(rating !== undefined ? { rating } : {}),
        },
      });
    }
    case "log_result": {
      const test = findTest(String(input.test ?? ""), world.tests);
      const at = atOf(input, world.now);
      if (!test) return { ok: false, problem: `no test called "${String(input.test ?? "")}"` };
      if (at === null || typeof input.value !== "number") return { ok: false, problem: "bad result" };
      return done({ type: "result", body: { testId: test.id, at, value: input.value } });
    }
    case "save_quote": {
      const text = optStr(input.text);
      return text ? done(quoteAction(text, optStr(input.credit) ?? "")) : { ok: false, problem: "no quote" };
    }
    default:
      return { ok: false, problem: "Nexus cannot do that" };
  }
}

/** Every tool call of a reply as actions, plus the calls that could not be used (shown to Dan, never applied). */
export function actionsFromTools(calls: readonly ToolCall[], world: NexusWorld): { actions: NexusAction[]; problems: string[] } {
  const actions: NexusAction[] = [];
  const problems: string[] = [];
  for (const call of calls.slice(0, 10)) {
    const r = fromTool(call, world);
    if (r.ok) actions.push(...r.actions);
    else problems.push(r.problem);
  }
  return { actions, problems };
}
