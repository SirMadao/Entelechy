/** What every Skills page shares: links, the current task, panels, charts and the form dialog. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { liveQuery } from "dexie";
import type { ActivityList } from "../../../shared/src/chronos";
import { dayKey } from "../../../shared/src/day";
import { starterPlan } from "../../../shared/src/skill-plans";
import { skillTrack, splitTask, type PracticeRow, type Skill } from "../../../shared/src/skills";
import { trackNow, type Step, type Track, type TrackNow } from "../../../shared/src/tracks";
import chess from "../assets/skills/chess.webp";
import electronics from "../assets/skills/electronics.webp";
import philosophy from "../assets/skills/philosophy.webp";
import piano from "../assets/skills/piano.webp";
import speaking from "../assets/skills/speaking.webp";
import { media, type Photo, type Recording, type Take } from "../db/media";
import type { SkillStore } from "../db/skills";
import type { SessionView } from "../db/timer";
import type { ChessReading } from "./chessReading";
import { duration } from "./format";
import { useNamePage } from "./pageTitle";

export interface Sk extends SkillStore {
  /** Games read from Chess.com and Lichess. */
  chess: ChessReading;
  /** Finished practice in every skill, newest first. */
  rows: PracticeRow[];
  /** This device's unfinished session, whatever it is for. */
  open: SessionView | null;
  activities: ActivityList;
  /** The London day. */
  today: string;
  /** Runs a change: saves it, syncs, and shows any problem at the top of the page. */
  run: (work: () => Promise<unknown>) => Promise<boolean>;
  minutesFor: (skill: Skill) => number;
  setMinutes: (skill: Skill, minutes: number) => void;
  /** Starts the shared timer on the skill's current task and opens it. */
  start: (skill: Skill, minutes?: number) => void;
}

const at = (skill: Skill, more = "") => `#/skills?skill=${skill}${more}`;
export const hrefs = {
  home: "#/skills", skill: (s: Skill) => at(s), plan: (s: Skill) => at(s, "&view=plan"), practice: (s: Skill) => at(s, "&view=practice"),
  finished: (s: Skill, session: string) => at(s, `&view=practice&done=${session}`), project: (id: string) => at("electronics", `&project=${id}`),
  notes: (s: Skill, more = "") => at(s, `&view=notes${more}`), page: (s: Skill, id: string) => at(s, `&view=notes&page=${id}`), newPage: (s: Skill, more = "") => at(s, `&view=notes&page=new${more}`),
  talk: (id: string) => at("speaking", `&talk=${id}`), step: (s: Skill, i: number) => at(s, `&view=plan&step=${i + 1}`),
  logTalk: (seconds: number) => at("speaking", `&log=${seconds}`),
};

export const monthDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
export const dayOf = (ms: number) => monthDay(dayKey(ms));
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What to practise now. Without a plan it is the starter plan's first step, so there is always something to do. */
export function taskOf(tracks: readonly Track[], skill: Skill, today: string): { track: Track | null; now: TrackNow | null; index: number | null; step: Step; task: string; rest: string } {
  const track = skillTrack(tracks, skill);
  const now = track && trackNow(track, today);
  const step = now?.step ?? track?.steps.at(-1) ?? starterPlan(skill, today).steps[0]!;
  const [task, rest] = splitTask(step.practice);
  return { track, now, index: now ? now.index : 0, step, task, rest };
}

const ART: Record<Skill, string> = { piano, chess, electronics, speaking, philosophy };
export const Art = ({ skill }: { skill: Skill }) => <img className="sk-art" src={ART[skill]} alt="" width="194" height="194" />;

export function Panel({ title, side, children, className = "" }: { title: string; side?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`} aria-label={title}>
    <div className="panel-head"><h2>{title}</h2>{side && (typeof side === "string" ? <span className="mono">{side}</span> : side)}</div>
    {children}
  </section>;
}
export const Aside = ({ title, children }: { title: string; children: ReactNode }) => <div className="sk-aside"><p className="sk-cap">{title}</p>{children}</div>;

/** The row of buttons over a skill's own page. */
export function SkillBar({ skill, name }: { skill: Skill; name: string }) {
  useNamePage(name);
  return <div className="sk-bar"><a className="button" href={hrefs.home}>Back to skills</a><a className="button" href={hrefs.plan(skill)}>View plan and tests</a></div>;
}
export function Hero({ skill, cap, title, children, acts }: { skill: Skill; cap: string; title: string; children?: ReactNode; acts: ReactNode }) {
  return <section className="panel sk-hero" aria-label={title}><Art skill={skill} /><div><p className="sk-cap">{cap}</p><h3>{title}</h3>{children && <p className="sk-lead">{children}</p>}</div><div className="acts">{acts}</div></section>;
}
export const StartButton = ({ sk, skill, what = "practice" }: { sk: Sk; skill: Skill; what?: string }) => {
  const mine = sk.open && sk.about.get(sk.open.id)?.skill === skill;
  return <button className="primary" onClick={() => sk.start(skill)}>{mine ? "Open the timer" : `Start ${sk.minutesFor(skill)} min ${what}`}</button>;
};

/** The two panels a skill shows before anything has been logged. */
export function FirstTime({ sk, skill, kit, track }: { sk: Sk; skill: Skill; kit: string; track: [string, string][] }) {
  const { task, rest, step } = taskOf(sk.tracks, skill, sk.today);
  return <div className="sk-pair">
    <Panel title="First practice" side={step.goal}><h3>{task}</h3>{rest && <p className="muted">{rest}</p>}<Aside title="Time to set aside"><p>{plural(sk.minutesFor(skill), "minute")} · {kit}</p></Aside></Panel>
    <Panel title="What you can track" side="No entries yet"><ul className="sk-list">{track.map(([name, text]) => <li key={name}><div><strong>{name}</strong><small>{text}</small></div></li>)}</ul></Panel>
  </div>;
}

/* ---------- Charts: every value is printed, so colour and height are never the only way to read one ---------- */

export function PracticeBars({ weeks }: { weeks: { label: string; ms: number; result: "pass" | "retry" | null }[] }) {
  const most = Math.max(1, ...weeks.map((w) => w.ms));
  const names = { pass: "Pass", retry: "Retry", none: "No test" };
  return <ol className="sk-chart sk-weeks" aria-label="Practice and test result each week" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
    {weeks.map((w) => <li key={w.label}><div className="sk-plot"><b style={{ bottom: `${(80 * w.ms) / most}%` }}>{Math.floor(w.ms / 60_000)}m</b><i style={{ height: `${(80 * w.ms) / most}%` }} /></div>
      <span className="mono">{w.label}</span><em data-result={w.result ?? "none"}>{names[w.result ?? "none"]}</em></li>)}
  </ol>;
}

export function ScoreLine({ label, points, low, high }: { label: string; points: { key: string; x: string; y: number }[]; low: number; high: number }) {
  const y = (v: number) => 12 + (70 * (v - low)) / Math.max(1, high - low);
  const x = (i: number) => (100 * (i + 0.5)) / points.length;
  const line = points.map((p, i) => `${x(i)},${100 - y(p.y)}`).join(" ");
  return <ol className="sk-chart sk-line" aria-label={label} style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon points={`${x(0)},100 ${line} ${x(points.length - 1)},100`} /><polyline points={line} vectorEffect="non-scaling-stroke" /></svg>
    {points.map((p) => <li key={p.key}><div className="sk-plot"><b style={{ bottom: `calc(${y(p.y)}% + 8px)` }}>{p.y}</b><u style={{ bottom: `${y(p.y)}%` }} /></div><span className="mono">{p.x}</span></li>)}
  </ol>;
}

/* ---------- Forms ---------- */

/** A form in a dialog. `save` returns whether it worked; the dialog closes only then. */
export function FormDialog({ title, save, ready = true, saveText = "Save", remove, onClose, children }: {
  title: string; save: () => Promise<boolean>; ready?: boolean; saveText?: string; remove?: { text: string; ask: string; go: () => Promise<boolean> } | undefined; onClose: () => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => ref.current?.showModal(), []);
  const act = async (work: () => Promise<boolean>) => {
    if (busy) return;
    setBusy(true);
    const ok = await work();
    setBusy(false);
    setFailed(!ok);
    if (ok) onClose();
  };
  return <dialog ref={ref} className="sk-dialog" aria-label={title} onClose={onClose}>
    <form onSubmit={(e) => { e.preventDefault(); if (ready) void act(save); }}>
      <div className="panel-head"><h2>{title}</h2><button type="button" aria-label="Close" onClick={onClose}>✕</button></div>
      {children}
      {failed && <p className="error" role="alert">That could not be saved. Check what you typed and try again.</p>}
      <div className="acts"><button className="primary" disabled={!ready || busy}>{saveText}</button>
        {remove && <button type="button" className="danger" onClick={() => { if (window.confirm(remove.ask)) void act(remove.go); }}>{remove.text}</button>}</div>
    </form>
  </dialog>;
}

/* ---------- Takes and photos, kept on this device ---------- */

export function useMedia(): (Take | Photo | Recording)[] {
  const [items, setItems] = useState<(Take | Photo | Recording)[]>([]);
  useEffect(() => {
    const sub = liveQuery(() => media.items.toArray()).subscribe({ next: (list) => setItems(list.sort((a, b) => b.at - a.at)), error: (err) => console.error("Could not read this device's recordings and photos", err) });
    return () => sub.unsubscribe();
  }, []);
  return items;
}
/** An address for a blob, released when it is no longer shown. */
export function useBlobUrl(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) { setUrl(undefined); return; }
    const made = URL.createObjectURL(blob);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [blob]);
  return url;
}
