/**
 * Getting feedback on a recorded talk (D-092): the recording becomes timed
 * words, the counts are made here, then the AI reads the words. Each part is
 * saved as soon as it is there, so a failure never pays for the same part
 * twice, and it carries on if Dan leaves the page.
 */
import { useSyncExternalStore } from "react";
import type { Saved, TalkBody } from "../../shared/src/skills";
import { checkWords, measure, MIN_WORDS, readReview, toLines, type TalkFeedbackBody } from "../../shared/src/speaking";
import { media } from "./db/media";
import { saveSkill } from "./db/skills";
import { db, sync } from "./state";

export type Progress = { stage: "words" | "reading" } | { stage: "failed"; problem: string };
let jobs: ReadonlyMap<string, Progress> = new Map();
const listeners = new Set<() => void>();
function show(id: string, p: Progress | null) {
  const next = new Map(jobs);
  if (p) next.set(id, p); else next.delete(id);
  jobs = next;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };
export const useTalkProgress = (id: string): Progress | undefined => useSyncExternalStore(subscribe, () => jobs.get(id));

class Refused extends Error {}
async function ask(path: string, body: Blob | object): Promise<Record<string, unknown>> {
  const blob = body instanceof Blob;
  let res: Response;
  try {
    res = await fetch(`/api/speaking/${path}`, { method: "POST", credentials: "same-origin", headers: { "content-type": blob ? body.type || "audio/webm" : "application/json" }, body: blob ? body : JSON.stringify(body) });
  } catch { throw new Refused("The server couldn’t be reached. Check your connection."); }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.status === 401) throw new Refused("Pair this device first, on the Device page.");
  if (!res.ok) throw new Refused(typeof data.error === "string" ? data.error : "Something went wrong on the server.");
  return data;
}

/** `goal` is what Dan chose to improve last time. `have` is a transcript already paid for. */
export async function getFeedback(talk: Saved<TalkBody>, goal: string, have?: TalkFeedbackBody): Promise<void> {
  const now = jobs.get(talk.id);
  if (now && now.stage !== "failed") return;
  try {
    let body = have;
    if (!body) {
      show(talk.id, { stage: "words" });
      const sound = (await media.items.where("owner").equals(talk.id).toArray()).find((m) => m.kind === "talk");
      if (!sound) throw new Refused("The recording is on another device. Ask for feedback there.");
      const words = checkWords((await ask(`transcript?seconds=${talk.seconds}`, sound.blob)).words);
      if (!words || words.length < MIN_WORDS) throw new Refused("There weren’t enough clear words in that recording to give feedback on.");
      body = { measures: measure(words), lines: toLines(words), review: null };
      await saveSkill(db, "talk.feedback", body, talk.id);
      sync.soon();
    }
    show(talk.id, { stage: "reading" });
    const review = readReview((await ask("feedback", { title: talk.title, goal, lines: body.lines })).feedback, body.lines);
    if (!review) throw new Refused("The written feedback didn’t come back properly.");
    await saveSkill(db, "talk.feedback", { ...body, review }, talk.id);
    // The first thing to improve becomes the goal for the next talk, unless Dan has set his own.
    const first = review.improve[0];
    const latest = (await db.records.where("ref").equals(talk.id).toArray()).filter((r) => r.kind === "talk.set").sort((a, b) => a.createdAt - b.createdAt).at(-1)?.body as TalkBody | undefined;
    if (first && latest && !latest.improve) await saveSkill(db, "talk.set", { ...latest, improve: first.text, line: latest.line || first.say }, talk.id);
    sync.soon();
    show(talk.id, null);
  } catch (err) {
    if (!(err instanceof Refused)) console.error(err);
    show(talk.id, { stage: "failed", problem: err instanceof Refused ? err.message : "Something went wrong. Your recording is safe on this device." });
  }
}
