/**
 * Opening and closing things by voice (D-097): "open the revision plan",
 * "go to Friday", "close it", "start my night stretch". Read on the device,
 * never by the AI. A place is an address in the app, sometimes with a panel
 * on that screen to bring into view.
 */
import { subjectNamed } from "../chronos";
import { dayKey } from "../day";
import { SKILL_INFO, SKILLS, type Skill } from "../skills";
import { resolveDay } from "./actions";
import { weekday } from "./briefing";
import { tidy } from "./commands";

export interface Place {
  /** How Nexus says it. Empty for something of Dan's own, whose name isn't read out. */
  name: string;
  hash: string;
  /** The heading or fold-out on that screen to bring into view. */
  panel?: string;
}

export type Move =
  | { go: "open"; place: Place }
  /** `place` null closes whatever was opened last. */
  | { go: "close"; place: Place | null }
  | { go: "home" | "back" };

/** Things of Dan's own that can be opened by name. */
export interface Library {
  books: { id: string; name: string }[];
  notes: { id: string; name: string }[];
  papers: { id: string; name: string }[];
  pages: { id: string; name: string; skill: Skill }[];
  sections: { id: string; name: string; skill: Skill }[];
  projects: { id: string; name: string }[];
  talks: { id: string; name: string }[];
}

/* ---------- the screens ---------- */

/** [spoken name, address, other names, panel] */
const FIXED: readonly (readonly [string, string, string, string?])[] = [
  ["Cockpit", "cockpit", "cockpit|cock pit|home|home screen|dashboard|main menu"],
  ["Today's schedule", "cockpit", "todays schedule", "Today’s schedule"],
  ["This week", "cockpit", "this week", "This week"],
  ["Chronos", "chronos", "chronos|cronos|kronos|chronus|cronus|calendar|google calendar|schedule|planner|timetable|day view"],
  ["Your to-dos", "chronos?tab=day", "to dos|todos|to do|to do list|todo list|to do lists|list"],
  ["This week's to-dos", "chronos?tab=week", "weekly to dos|weekly to do list|weeks to dos|weeks list|weekly list"],
  ["Activities", "chronos?tab=activities", "activities|activity list"],
  ["Weekly routine", "chronos", "weekly routine|routine|week template|weekly template", "Weekly routine"],
  ["Skill plan", "chronos", "skill plan|skill plans", "Skill plan"],
  ["Sanctuary", "sanctuary", "sanctuary|the sanctuary|timer|focus timer|sanctuary timer|focus|focus mode"],
  ["Recent sessions", "sanctuary", "recent sessions|focus sessions|sessions", "Recent sessions"],
  ["Subjects and activities", "sanctuary", "subjects and activities|subjects", "Subjects and activities"],
  ["Academy", "academy?view=overview", "academy|the academy|a levels|a level"],
  ["Revision plan", "academy?view=overview", "revision plan|a level plan|study plan", "Revision plan"],
  ["Redo", "academy?view=overview", "redo|redo list|redos|marks to redo|questions to redo", "Redo"],
  ["Topics", "academy?view=overview", "topics|topic list", "Topics"],
  ["Exam papers", "academy?view=overview", "exam papers|exams|exam dates", "Exam papers"],
  ["Past papers", "academy?view=papers", "past papers|papers|past paper|paper marks|marks"],
  ["Revision sheet", "academy?view=sheet", "sheet|sheets|revision sheet|academy sheet|spreadsheet|google sheet|topic sheet"],
  ["Athena", "athena", "athena|athina|athens"],
  ["Your library", "athena?view=library", "library|books|book shelf|bookshelf"],
  ["Your notes", "athena?view=notes", "notes|athena notes|book notes"],
  ["Your quotes", "athena?view=quotes", "quotes|quote wall"],
  ["Reading", "athena?view=reading", "reading|reading goal|reading list|reading log"],
  ["Odyssey", "odyssey", "odyssey|oddyssey|odessy|the odyssey"],
  ["Quest board", "odyssey?tab=quests", "quests|quest|quest board|weekly quests"],
  ["Titles", "odyssey?tab=titles", "titles"],
  ["Achievements", "odyssey?tab=achievements", "achievements|badges|hall of fame"],
  ["XP history", "odyssey?tab=history", "xp history|xp|experience|xp log|x p"],
  ["Athlete", "athlete?tab=stretches", "athlete|the athlete"],
  ["Stretches", "athlete?tab=stretches", "stretches|stretching|stretch"],
  ["Morning stretches", "athlete?tab=stretches", "morning stretches|morning stretch", "morning stretches"],
  ["Night stretches", "athlete?tab=stretches", "night stretches|night stretch|evening stretches|bedtime stretches", "night stretches"],
  ["Stretch history", "athlete?tab=stretches", "stretch history", "Stretch history"],
  ["Workouts", "athlete?tab=workouts", "workouts|workout|training|gym|training week"],
  ["Workout log", "athlete?tab=workouts", "workout log|workout history", "Workout log"],
  ["Older workouts", "athlete?tab=workouts", "older workouts|old workouts", "Older workouts"],
  ["Football", "athlete?tab=football", "football|matches|football log"],
  ["Match log", "athlete?tab=football", "match log", "Match log"],
  ["Recovery", "athlete?tab=football", "recovery|football recovery", "Recovery"],
  ["Tactics board", "athlete?tab=football", "tactics board|tactics", "Tactics board"],
  ["Athletics", "athlete?tab=athletics", "athletics|track and field"],
  ["Skills", "skills", "skills|skill"],
  ["Observatory", "observatory", "observatory|the observatory|insights|statistics|stats"],
  ["Graphs", "observatory?tab=graphs", "graphs|graph|charts"],
  ["Study insights", "observatory?tab=study", "study insights|study stats|study graphs|observatory study"],
  ["Focus insights", "observatory?tab=focus", "focus insights|focus stats|focus graphs|observatory focus"],
  ["Body insights", "observatory?tab=body", "body|body insights|body stats|sleep chart|sleep graph|health graphs"],
  ["Weekly review", "observatory?tab=review", "weekly review|review|week review"],
  ["Settings", "device", "settings|setting|device|device and data|devices|preferences|options"],
  ["Voice settings", "device", "nexus settings|voice settings|your settings", "Nexus"],
  ["Motion settings", "device", "motion|motion settings|animation settings|animations", "Motion"],
  ["iPhone health", "device", "iphone health|health|health settings", "iPhone health"],
  ["Your data", "device", "my data|data|export|exports|backup|backups", "Your data"],
];

/** Every screen by its spoken name, for the language layer. */
export const SCREEN_NAMES: readonly string[] = [...FIXED.map(([name]) => name), ...SKILLS.map((s) => SKILL_INFO[s].name)];

const SKILL_WORDS: Record<Skill, string> = {
  piano: "piano|keyboard", chess: "chess", electronics: "electronics|electronic|arduino", speaking: "public speaking|speaking|speeches|talks", philosophy: "philosophy",
};

const strip = (s: string) => {
  let t = s.replace(/[“”"‘’']/g, "").replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
  for (let was = ""; was !== t; ) {
    was = t;
    t = t.replace(/^(?:up|to|the|my|our|a|an|me|on|into|in|entelechys?) (?=.)/, "")
      .replace(/(?<=.) (?:up|page|screen|tab|module|panel|window|app|area|again|now|for me|please|sir|nexus|(?:in|on|from) entelechy)$/, "").trim();
  }
  return t;
};

const NAMES = new Map(FIXED.flatMap(([name, hash, words, panel]) => [name.toLowerCase(), ...words.split("|")].map((w) => [strip(w), { name, hash: `#/${hash}`, ...(panel ? { panel } : {}) } as Place] as const)));

const SUBJECT_IDS: Record<string, string> = { "AQA Maths": "aqa-7357", "Edexcel Further Maths": "edexcel-9fm0", "OCR Computer Science": "ocr-h446" };

function skillPlace(t: string): Place | null {
  for (const skill of SKILLS) {
    const m = new RegExp(`^(?:${SKILL_WORDS[skill]})(?: (skill|skills|plan|roadmap|road map|steps|tests|step \\d{1,2}|notebook|note book|notes|practice|practise))?$`).exec(t)
      ?? new RegExp(`^(plan|roadmap|road map|steps|notebook|notes|practice|step \\d{1,2}) (?:for|of|on|in) (?:the |my )?(?:${SKILL_WORDS[skill]})(?: plan)?$`).exec(t);
    if (!m) continue;
    const at = `#/skills?skill=${skill}`, { name } = SKILL_INFO[skill], what = m[1] ?? "";
    const step = /\d+/.exec(what)?.[0];
    if (step) return { name: `${name}, step ${step}`, hash: `${at}&view=plan&step=${step}` };
    if (/^(?:plan|roadmap|road map|steps|tests)$/.test(what)) return { name: `${name} plan`, hash: `${at}&view=plan` };
    if (/^(?:note|notes|notebook|note book)$/.test(what)) return { name: `${name} notebook`, hash: `${at}&view=notes` };
    if (/^practi[cs]e$/.test(what)) return { name: `${name} practice`, hash: `${at}&view=practice` };
    return { name, hash: at };
  }
  return null;
}

function subjectPlace(t: string): Place | null {
  const m = /^(.+?)(?: (?:in )?(academy|sheet|revision sheet|spreadsheet|topics|revision))?$/.exec(t.replace(/^(sheet|topics) (?:for|in|on) (.+)$/, "$2 $1"));
  const s = m && subjectNamed(m[1]!);
  if (!s) return null;
  const sheet = /sheet/.test(m[2] ?? "");
  return { name: `${s.name}${sheet ? " sheet" : ""}`, hash: `#/academy?view=${sheet ? "sheet" : "overview"}&subject=${SUBJECT_IDS[s.subject]}`, ...(m[2] === "topics" ? { panel: "Topics" } : {}) };
}

const DAY = "(?:today|tomorrow|yesterday|(?:next )?(?:mon|tues|wednes|thurs|fri|satur|sun)day)";
function dayPlace(t: string, now: number): Place | null {
  const m = new RegExp(`^(?:(?:chronos|calendar|schedule|plan|plans|day) (?:for |on )?)?(${DAY})s?(?: (?:in )?(?:chronos|calendar|schedule|plan|plans))?$`).exec(t);
  const day = m && resolveDay(m[1]!, now);
  if (!day) return null;
  return { name: day === dayKey(now) ? "Today" : m[1] === "tomorrow" || m[1] === "yesterday" ? m[1][0]!.toUpperCase() + m[1].slice(1) : weekday(day), hash: `#/chronos?day=${day}` };
}

/** A screen, tab, panel, subject, skill or day by its name. */
export function placeNamed(words: string, now: number): Place | null {
  const t = strip(tidy(words));
  return NAMES.get(t) ?? skillPlace(t) ?? subjectPlace(t) ?? dayPlace(t, now);
}

/* ---------- Dan's own things ---------- */

const SMALL = new Set("the a an my of on in for to and s".split(" "));
/** "Paper 1" and "P1" are the same paper. */
const tokens = (s: string) => strip(tidy(s.replace(/[’']/g, ""))).replace(/\b(?:core pure|cp) ?(\d)\b/g, "cp$1").replace(/\b(?:further mechanics|fm) ?(\d)\b/g, "fm$1").replace(/\b(?:paper|p) ?(\d)\b/g, "p$1").split(" ").filter((w) => w && !SMALL.has(w));

type Kind = keyof Library;
const KIND_WORDS: [RegExp, Kind[]][] = [
  [/^(?:past |exam )?paper (?!\d)|\bpast paper\b| paper$/, ["papers"]],
  [/^(?:book|novel) | (?:book|novel)$/, ["books"]],
  [/^(?:page|notebook) (?:on |about |called |for )?|^section (?:on |about |called |for )?| section$/, ["pages", "sections"]],
  [/^notes? (?:on |about |called |for )?| notes?$/, ["notes", "pages", "sections"]],
  [/^project (?:called )?| project$/, ["projects"]],
  [/^(?:talk|speech) (?:on |about |called )?| (?:talk|speech)$/, ["talks"]],
];
const ALL: Kind[] = ["papers", "books", "pages", "sections", "projects", "talks", "notes"];

const address = (kind: Kind, x: { id: string; name: string; skill?: Skill }): Place => {
  const id = encodeURIComponent(x.id);
  switch (kind) {
    case "papers": return { name: x.name.replace(" · ", ", "), hash: `#/academy?view=papers&paper=${id}` };
    case "books": return { name: "", hash: `#/athena?book=${id}` };
    case "notes": return { name: "", hash: `#/athena?note=${id}` };
    case "pages": return { name: "", hash: `#/skills?skill=${x.skill}&view=notes&page=${id}` };
    case "sections": return { name: "", hash: `#/skills?skill=${x.skill}&view=notes&section=${id}` };
    case "projects": return { name: "", hash: `#/skills?skill=electronics&project=${id}` };
    case "talks": return { name: "", hash: `#/skills?skill=speaking&talk=${id}` };
  }
};

/** Dan's own books, papers, notes and pages that the words name: the one of exactly that name, else those holding every word. */
export function findOwn(words: string, lib: Library): Place[] {
  const t = strip(tidy(words));
  const hint = KIND_WORDS.find(([re]) => re.test(t));
  const look = (kinds: Kind[], said: string): Place[] => {
    const want = tokens(said);
    if (!want.length) return [];
    const all = kinds.flatMap((kind) => lib[kind].map((x) => ({ kind, x, has: tokens(x.name) })));
    const exact = all.find(({ has }) => has.join(" ") === want.join(" "));
    if (exact) return [address(exact.kind, exact.x)];
    let hits = all.filter(({ has }) => want.every((w) => has.includes(w)));
    // "Maths" is Maths, never Further Maths.
    if (!want.includes("further")) hits = hits.some(({ has }) => !has.includes("further")) ? hits.filter(({ kind, has }) => kind !== "papers" || !has.includes("further")) : hits;
    return hits.map(({ kind, x }) => address(kind, x));
  };
  const named = hint ? look(hint[1], t.replace(hint[0], " ")) : [];
  return named.length ? named : look(ALL, t);
}

/* ---------- what Dan said ---------- */

export type Ask =
  /** `sure`: only opening can be meant, so not finding it is worth saying. */
  | { ask: "open"; words: string; sure: boolean }
  | { ask: "close"; words: string | null }
  | { ask: "launch"; what: "morning" | "night" | "workout" }
  | { ask: "home" | "back" | "nexus" | "workspace" };

/** Asked to open, close or start something, or null. The words are looked up by `placeNamed` and `findOwn`. */
export function parseAsk(said: string, now: number): Ask | null {
  if (isLeave(said)) return null;
  const t = tidy(said).replace(/,/g, "").replace(/^(?:(?:now|then|and|just|go ahead and) )+/, "").replace(/ (?:sir|now|again)$/, "").replace(/(?<! (?:the|full|big|to|me)|^\S+| up) nexus$/, "").trim();
  const start = /^(?:start|begin|do|run|open|play|lets do|lets start|time for) (?:(?:on|with|the|my|a|todays|doing) )*(morning|night|nighttime|evening|bedtime)?(?: )?(stretch(?:es|ing)?|workout|work out|gym session|gym workout|training|training session|exercises?)(?: (?:routine|session))?(?: (?:for )?(?:today|tonight|this morning|this evening))?$/.exec(t);
  if (start && !(t.startsWith("open") && !start[1])) {
    if (!start[2]!.startsWith("stretch")) return start[1] ? null : { ask: "launch", what: "workout" };
    const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/London" }).format(now));
    return { ask: "launch", what: start[1] ? (start[1] === "morning" ? "morning" : "night") : hour < 15 ? "morning" : "night" };
  }
  // Vivaldi's workspaces. A page can't reach another browser, so the Windows helper does these (D-099).
  if (/^(?:open|go to|switch to|show me|bring up|take me to|close|leave|exit)\b.*\bworkspaces?$/.test(t)) return { ask: "workspace" };
  if (/^(?:go back|back|take me back|previous (?:page|screen)|go to the (?:last|previous) (?:page|screen))$/.test(t)) return { ask: "back" };
  if (/^(?:go home|take me home)$/.test(t) || /^(?:close|shut) (?:everything|all|all of it|it all|all of them)$/.test(t)) return { ask: "home" };
  const shut = /^(?:close|shut|hide|exit|dismiss|collapse|get rid of|get out of|come out of|leave)(?: (.+))?$/.exec(t);
  if (shut) {
    const words = strip((shut[1] ?? "").replace(/ down$/, ""));
    return !words || /^(?:it|this|that|down|one|this one|that one|page|screen|window|panel|tab|menu|box)$/.test(words) ? { ask: "close", words: null } : { ask: "close", words };
  }
  if (/^(?:open|show|show me|bring up|pull up|go to) (?:nexus|yourself|(?:the |your )?(?:full|big|nexus) (?:screen|window|nexus))$|^(?:full screen|show yourself)$/.test(t)) return { ask: "nexus" };
  const sure = /^(?:open(?: up)?|launch|bring up|pull up|load(?: up)?|unfold|expand) (.+)$/.exec(t);
  if (sure) return { ask: "open", words: sure[1]!, sure: true };
  const maybe = /^(?:go (?:back )?(?:to|into|on)|take me (?:back )?to|bring me to|switch (?:back )?to|jump to|navigate to|show(?: me)?|view|see|let me see|i want to see|get me) (.+)$/.exec(t);
  return maybe ? { ask: "open", words: maybe[1]!, sure: false } : null;
}

/** "Close Nexus" and the like: the conversation is over. */
export const isLeave = (said: string) => /^(?:close|shut|hide|exit|dismiss)(?: down)? (?:nexus|yourself)(?: down)?$|^nexus (?:close|off)$/.test(said.toLowerCase().replace(/[.!?,]/g, "").trim());
