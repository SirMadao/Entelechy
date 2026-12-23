/**
 * Nexus on the device (R5, D-057): turns what Dan says or types into proposed
 * records, and saves them only once he confirms.
 *
 * Order of trying: Nexus Core first (free, private, offline). Only if Core
 * does not understand, and the language layer is on and under the £2 cap,
 * the words plus the allowlisted context (shared/src/nexus/context.ts) go to
 * the Worker, which asks the AI model. Whatever comes back is checked on the
 * device like any record before Dan sees it.
 */
import { newId } from "../../../shared/src/ids";
import { foldActivities, foldBlocks } from "../../../shared/src/chronos";
import { foldSkills } from "../../../shared/src/skills";
import { foldTodos } from "../../../shared/src/todos";
import { foldTracks } from "../../../shared/src/tracks";
import type { EntRecord } from "../../../shared/src/records";
import { subject } from "../../../shared/src/academy/subjects";
import {
  ACTION_KINDS, actionsFromTools, answerQuestion, answerStudyQuestion, checkAction, CORE_HINT, dayFacts, findTodos, followUp, HISTORY_LIMITS, mappingFromTool, MAX_PDF_BYTES, nexusContext, needsCalendar, nexusWorld, parseCommand, parseDeed, parseQuestion,
  parseStudyQuestion, studyContext, studyFacts, weeklySummary, type Asked, type MappingDraft, type NexusAction, type NexusPlan, type Turn, type WeekFacts,
} from "../../../shared/src/nexus";
import type { EntelechyDb } from "../db/db";
import { foldSessions } from "../db/timer";
import { calendarNow } from "./calendar";
import { doDeed } from "./deeds";
import { askStream } from "./stream";
import { getMeta, setMeta, write } from "../db/write";

/** Where an answer came from, shown on every reply (R5: "always visible"). */
export type NexusSource = { where: "device" } | { where: "sent"; provider: string; model: string; costPence: number; spentPence: number; capPence: number };

export interface NexusAnswer extends NexusPlan {
  source: NexusSource;
  /** Things the model proposed that failed the checks; shown, never saved. */
  problems: string[];
  /** Nexus did something there and then, so there may be records to sync. */
  did?: boolean;
}

export interface NexusStatus {
  configured: boolean;
  source: { provider: string; model: string };
  month: string;
  spentPence: number;
  capPence: number;
  requests: number;
}

const LANGUAGE_LAYER = "nexus.languageLayer";

/** Whether Dan has the language layer switched on (default on). Core always works. */
export async function languageLayerOn(db: EntelechyDb): Promise<boolean> {
  return (await getMeta<boolean>(db, LANGUAGE_LAYER)) !== false;
}
export const setLanguageLayer = (db: EntelechyDb, on: boolean) => setMeta(db, LANGUAGE_LAYER, on);

export async function api<T>(path: string, init?: RequestInit): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
  try {
    const res = await fetch(path, { credentials: "same-origin", ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } });
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    return res.ok ? { ok: true, data } : { ok: false, status: res.status, error: data.error ?? `Nexus request failed (${res.status})` };
  } catch {
    return { ok: false, status: 0, error: "Offline" };
  }
}

export async function nexusStatus(): Promise<NexusStatus | null> {
  const r = await api<NexusStatus>("/api/nexus/status");
  return r.ok ? r.data : null;
}

/** How long a conversation stays in mind. */
const RECALL_MS = 5 * 60_000;
/** This conversation, in memory only: the last question Core answered, and the turns the language layer may see. */
let recent: { at: number; asked: Asked | null; turns: Turn[] } = { at: 0, asked: null, turns: [] };

function remember(at: number, said: string, reply: string, asked: Asked | null) {
  const clip = (s: string) => s.trim().slice(0, HISTORY_LIMITS.text);
  recent = { at, asked, turns: [...recent.turns, { said: clip(said), reply: clip(reply) }].slice(-HISTORY_LIMITS.turns) };
}

function studyFrom(records: readonly EntRecord[], now: number) {
  return studyFacts({
    now, sessions: foldSessions(records).sessions.filter((s) => !s.discarded), activities: foldActivities(records).all,
    blocks: foldBlocks(records), skills: foldSkills(records), tracks: foldTracks(records),
  });
}

/** "And tomorrow?" after a question about a day, read as that question again. */
const asDay = (said: string) => said.trim().replace(/^(?:(?:hey )?nexus,? )?(?:and |but )?(?:(?:what|how) about |and )?/i, "what have I got ");

/**
 * Asks Nexus. Everyday actions said plainly are done at once (D-090). Anything else only
 * comes back as a proposal: pass the actions Dan confirms to `applyActions`.
 * `onSentence` hears each sentence of an AI reply as soon as it is written, so
 * Nexus can start speaking before the whole answer is in.
 */
export async function askNexus(db: EntelechyDb, said: string, now = Date.now(), onSentence?: (sentence: string) => void): Promise<NexusAnswer> {
  const records = await db.records.toArray();
  const world = nexusWorld(records, now);
  const deed = parseDeed(said, now, world.activities);
  // "Done 20 sit-ups" and "tick off integration" are commands too, so a tick that doesn't name the list gives way to them,
  // unless a to-do has exactly the name of what would be a revision tick.
  const loose = deed?.ask === "todo.tick" && !deed.sure;
  const core = deed && !loose ? null : parseCommand(said, world);
  const command = !!core && (core.actions.length > 0 || !!core.choose?.length);
  const revision = [...(core?.actions ?? []), ...(core?.choose ?? [])].every((a) => a.type === "revision");
  if (deed && (!command || (revision && deed.ask === "todo.tick" && findTodos(deed.title, foldTodos(records), now).exact))) {
    const plan = await doDeed(db, deed, now);
    if (plan) return { ...plan, source: { where: "device" }, problems: [], did: true };
  }
  if (now - recent.at > RECALL_MS) recent = { at: 0, asked: null, turns: [] };
  const before = recent.asked;
  if (core) {
    // Remembered so the language layer can follow "make it four sets" (D-093).
    if (core.actions.length) remember(now, said, core.reply, before);
    return { ...core, source: { where: "device" }, problems: [] };
  }
  const question = parseQuestion(said, now) ?? (before?.about === "day" && before.q.ask === "day" ? parseQuestion(asDay(said), now) : null);
  if (question) {
    const facts = dayFacts(records, needsCalendar(question) ? await calendarNow() : null, now);
    const plan = answerQuestion(question, facts);
    remember(now, said, plan.reply, { about: "day", q: question });
    return { ...plan, source: { where: "device" }, problems: [] };
  }
  const activities = foldActivities(records).all;
  const direct = parseStudyQuestion(said, now, activities);
  const study: Asked | null = direct ? { about: "study", q: direct } : before && followUp(said, before, now, activities);
  if (study?.about === "study") {
    const plan = answerStudyQuestion(study.q, studyFrom(records, now));
    remember(now, said, plan.reply, study);
    return { ...plan, source: { where: "device" }, problems: [] };
  }

  const device = (reply: string): NexusAnswer => ({ actions: [], reply, source: { where: "device" }, problems: [] });
  if (!said.trim()) return device("I didn't catch that, sir.");
  if (!(await languageLayerOn(db))) return device(`The language layer is off. ${CORE_HINT}`);

  const r = await askStream({
    said: said.trim().slice(0, 1000), context: { ...nexusContext(records, now), ...studyContext(studyFrom(records, now)) },
    ...(recent.turns.length ? { history: recent.turns } : {}),
  }, onSentence);
  if (!r.ok) {
    const why = r.status === 402 ? "This month's £2 limit is reached, so I'm on Core until the 1st." : r.status === 0 ? "I can't reach the server right now." : r.error;
    return device(`${why} ${CORE_HINT}`);
  }
  const { actions, problems } = actionsFromTools(r.data.tools, world);
  const reply = r.data.reply || (actions.length ? "Ready to confirm, sir." : "I'm not sure what to make of that, sir.");
  remember(now, said, reply, null);
  return {
    actions, reply, problems,
    source: { where: "sent", provider: r.data.source.provider, model: r.data.source.model, costPence: r.data.costPence, spentPence: r.data.spentPence, capPence: r.data.capPence },
  };
}

/**
 * Saves the actions Dan confirmed, each as a new record (a block, workout,
 * tick...). Each is checked again first; any that fail are skipped and named.
 * Returns the new records' refs, which Dan can undo the usual way.
 */
export async function applyActions(db: EntelechyDb, actions: readonly NexusAction[], now = Date.now()): Promise<{ saved: { type: NexusAction["type"]; ref: string }[]; skipped: string[] }> {
  const saved: { type: NexusAction["type"]; ref: string }[] = [];
  const skipped: string[] = [];
  let n = 0;
  for (const a of actions) {
    const check = checkAction(a, now);
    if (!check.ok) {
      skipped.push(check.problem);
      continue;
    }
    const at = now + n++;
    const ref = newId(at);
    await write(db, ACTION_KINDS[a.type], ref, a.body as never, { now: at });
    saved.push({ type: a.type, ref });
  }
  return { saved, skipped };
}

/** The weekly review: Core's lines always, plus Nexus's written version when the language layer is on and under the cap. */
export async function weeklyReview(db: EntelechyDb, facts: WeekFacts): Promise<{ lines: string[]; written: string | null; source: NexusSource }> {
  const lines = weeklySummary(facts);
  if (!(await languageLayerOn(db))) return { lines, written: null, source: { where: "device" } };
  const r = await api<{ text: string; source: { provider: string; model: string }; costPence: number; spentPence: number; capPence: number }>(
    "/api/nexus/summary", { method: "POST", body: JSON.stringify({ facts }) },
  );
  if (!r.ok || !r.data.text) return { lines, written: null, source: { where: "device" } };
  return { lines, written: r.data.text, source: { where: "sent", provider: r.data.source.provider, model: r.data.source.model, costPence: r.data.costPence, spentPence: r.data.spentPence, capPence: r.data.capPence } };
}

export async function base64(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * Asks Nexus to draft a new paper's mapping (D-027) from its pasted text or
 * its PDF. The draft goes into the "Map a new paper" grid for Dan to check;
 * nothing is saved until he saves the paper as usual.
 */
export async function draftMapping(subjectId: string, component: string, paper: { text: string } | { pdf: Blob }): Promise<MappingDraft & { error?: string }> {
  const spec = subject(subjectId);
  if (!spec) return { rows: [], problems: [], error: "Unknown subject" };
  if ("pdf" in paper && paper.pdf.size > MAX_PDF_BYTES) return { rows: [], problems: [], error: "That PDF is over 8 MB. Try the question paper on its own." };
  const body = "pdf" in paper ? { subject: subjectId, component, pdfBase64: await base64(paper.pdf) } : { subject: subjectId, component, paperText: paper.text };
  const r = await api<{ mapping: unknown }>("/api/nexus/mapping", { method: "POST", body: JSON.stringify(body) });
  if (!r.ok) return { rows: [], problems: [], error: r.status === 402 ? "This month's £2 limit is reached. Map this one by hand." : r.error };
  return mappingFromTool(r.data.mapping, spec, component);
}
