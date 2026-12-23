import { EmptyState } from "./Shell";
/**
 * The weekly routine under Chronos's day view (D-068): a template of each
 * weekday that Dan can read, edit, and copy onto real days as blocks.
 */
import { useEffect, useRef, useState } from "react";
import { activity, addDays, BLOCK_SUBJECTS, minuteOfDay, mondayOf, type ActivityList } from "../../../shared/src/chronos";
import { DAY_NAMES, dowOf, MAX_SLOT_NOTE, MAX_SLOT_TITLE, restOfWeek, slotClock, slotsProblem, studyMinutes, type Slot } from "../../../shared/src/week-template";
import { importWeek, loadTemplate, saveTemplateDay } from "../db/chronos";
import { db, onNewRecords, sync } from "../state";
import { duration } from "./format";
import "./WeekTemplate.css";

const hours = (min: number) => duration(min * 60_000);
const shortDate = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
/** The day's list is split where Dan's day changes: midday and 17:00. */
const PARTS = [["Morning", 0, 720], ["Afternoon", 720, 1020], ["Evening", 1020, 1440]] as const;
const fromInput = (text: string, end: boolean) => {
  const m = /^(\d{2}):(\d{2})/.exec(text);
  if (!m) return NaN;
  const min = Number(m[1]) * 60 + Number(m[2]);
  return end && min === 0 ? 1440 : min; // A slot ending at 00:00 ends at midnight.
};

export function WeekTemplate({ day, today, now, acts, planDays, changed, notify }: {
  /** The day Chronos is showing: its week is where the template is copied to. */
  day: string;
  today: string;
  now: number;
  acts: ActivityList;
  /** Copies the template onto these days. */
  planDays: (days: string[], template: Slot[][]) => Promise<void>;
  changed: () => Promise<void>;
  notify: (message: string) => void;
}) {
  const [template, setTemplate] = useState<Slot[][] | null>(null);
  const [dow, setDow] = useState(dowOf(day));
  const [editing, setEditing] = useState<{ index: number | null; slot: Slot } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const refresh = async () => setTemplate(await loadTemplate(db));
  useEffect(() => { void refresh(); return onNewRecords(() => void refresh()); }, []);
  const pick = (d: number) => { setDow(d); setEditing(null); setProblem(null); };
  useEffect(() => pick(dowOf(day)), [day]);

  if (!template) return null;
  const slots = template[dow]!;
  const empty = template.every((d) => !d.length);
  const target = addDays(mondayOf(day), dow);
  const rest = restOfWeek(day < today ? today : day, today).filter((d) => template[dowOf(d)]!.length);
  const wholeWeek = day > today && dowOf(day) === 0;
  const planned = slots.filter((s) => s.activityId).length;
  // The week map runs from the hour of the earliest slot to midnight.
  const from = Math.min(1080, ...template.flat().map((s) => Math.floor(s.start / 60) * 60));
  const pct = (min: number) => `${((min - from) / (1440 - from)) * 100}%`;
  const totals = new Map<string, number>();
  for (const s of template.flat()) if (s.activityId) totals.set(s.activityId, (totals.get(s.activityId) ?? 0) + s.end - s.start);
  const legend = [...totals].sort((a, b) => b[1] - a[1]).flatMap(([id, min]) => { const a = activity(id, acts.all); return a ? [{ a, min }] : []; });
  const nowMin = dow === dowOf(today) ? minuteOfDay(now) : null;

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try { await work(); setProblem(null); } catch (err) { setProblem(err instanceof Error ? err.message : String(err)); } finally { setBusy(false); }
  };
  const save = (next: Slot[]) => run(async () => {
    next.sort((a, b) => a.start - b.start);
    const wrong = slotsProblem(next);
    if (wrong) throw new Error(wrong);
    await saveTemplateDay(db, dow, next);
    await refresh();
    setEditing(null);
    sync.soon();
  });
  const load = (f: File) => run(async () => {
    const days = await importWeek(db, await f.text(), f.name);
    await Promise.all([refresh(), changed()]);
    sync.soon();
    notify(`Weekly routine loaded: ${days} ${days === 1 ? "day" : "days"}.`);
  });
  const add = () => {
    const start = Math.min(slots.at(-1)?.end ?? 8 * 60, 1410);
    setEditing({ index: null, slot: { start, end: start + 30, title: "", activityId: null, subject: null } });
  };

  return (
    <section className="panel week-template" aria-labelledby="week-title">
      <div className="panel-head">
        <h2 id="week-title">Weekly routine</h2>
        <button className="routine-file" disabled={busy} onClick={() => file.current?.click()}>{empty ? "Load a routine file" : "Load another file"}</button>
        <input ref={file} type="file" hidden accept=".json,application/json" aria-label="Routine file" onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void load(f);
        }} />
      </div>
      <div className="wt-map">
        <div className="wt-hours" aria-hidden="true">{!empty && [6, 9, 12, 15, 18, 21].filter((h) => h * 60 >= from).map((h) => <span key={h} style={{ top: pct(h * 60) }}>{String(h).padStart(2, "0")}</span>)}</div>
        <div className="wt-days" role="tablist" aria-label="Day of the routine">
          {DAY_NAMES.map((name, i) => (
            <button key={name} role="tab" aria-label={name} aria-selected={i === dow} onClick={() => pick(i)}>
              <span className={i === dowOf(today) ? "wt-today" : undefined}>{name.slice(0, 3)}</span>
              {!empty && (
                <span className="wt-rail" aria-hidden="true">
                  {template[i]!.map((s) => {
                    const a = s.activityId ? activity(s.activityId, acts.all) : undefined;
                    return <i key={s.start} className={a ? "plans" : undefined} style={{ top: pct(s.start), height: `calc(${((s.end - s.start) / (1440 - from)) * 100}% - 1px)`, ...(a ? { "--tone": a.colour } : {}) } as React.CSSProperties} />;
                  })}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      {legend.length > 0 && (
        <ul className="wt-legend" aria-label="Hours a week">
          {legend.map(({ a, min }) => <li key={a.id} style={{ "--tone": a.colour } as React.CSSProperties}>{a.name} <span>{hours(min)}</span></li>)}
        </ul>
      )}
      {problem && <p className="wt-problem" role="alert">{problem}</p>}
      {empty && !editing && <EmptyState>Your ideal week goes here. Load a routine file, or add the first slot yourself.</EmptyState>}

      <div className="wt-dayhead">
        <div>
          <h3>{DAY_NAMES[dow]}</h3>
          {slots.length > 0 && (
            <p className="wt-sum mono small" data-testid="routine-study">
              Study {hours(studyMinutes(slots, acts.all))} on {DAY_NAMES[dow]} · {hours(template.reduce((n, d) => n + studyMinutes(d, acts.all), 0))} a week
            </p>
          )}
        </div>
        <button disabled={busy} onClick={add}>＋ New {DAY_NAMES[dow]} slot</button>
      </div>
      {editing && (
        <SlotForm key={editing.index ?? "new"} slot={editing.slot} acts={acts} busy={busy} onCancel={() => { setEditing(null); setProblem(null); }}
          onSave={(s) => void save(editing.index === null ? [...slots, s] : slots.map((x, i) => (i === editing.index ? s : x)))}
          onDelete={editing.index === null ? undefined : () => void save(slots.filter((_, i) => i !== editing.index))} />
      )}

      <div className="wt-parts">
        {PARTS.map(([part, a, b]) => {
          const inPart = slots.flatMap((s, i) => (s.start >= a && s.start < b ? [{ s, i }] : []));
          return inPart.length > 0 && (
            <section key={part} aria-label={`${DAY_NAMES[dow]} ${part.toLowerCase()}`}>
              <h4>{part}</h4>
              <ol className="wt-slots">
                {inPart.map(({ s, i }) => {
                  const a = s.activityId ? activity(s.activityId, acts.all) : undefined;
                  const current = nowMin !== null && s.start <= nowMin && s.end > nowMin;
                  return (
                    <li key={`${s.start}-${s.title}`} className={`${a ? "plans" : ""}${current ? " wt-current" : ""}`} aria-current={current ? "time" : undefined} style={a ? { "--tone": a.colour } as React.CSSProperties : undefined}>
                      <button aria-label={`Edit ${s.title}, ${slotClock(s.start)} to ${slotClock(s.end)}`} onClick={() => { setProblem(null); setEditing({ index: i, slot: s }); }}>
                        <time>{slotClock(s.start)}–{slotClock(s.end)}{current && <em>Now</em>}</time>
                        <span><b>{s.title}</b>{s.note && <small>{s.note}</small>}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>

      {!empty && (
        <div className="wt-send">
          <div>
            <h3>Put it in your calendar</h3>
            <p>
              This copies the coloured slots onto real dates in Chronos, and into Google Calendar if it is connected. The plain slots stay here as a guide.
              {" "}{target < today ? `${shortDate(target)} has passed, so move Chronos to a later week to copy ${DAY_NAMES[dow]}.` : "Anything already in your calendar is left alone."}
            </p>
          </div>
          <div className="wt-actions">
            <button className="primary" disabled={busy || target < today || !planned} onClick={() => void run(() => planDays([target], template))}>Copy {shortDate(target)}</button>
            <button disabled={busy || !rest.length} onClick={() => void run(() => planDays(rest, template))}>{rest.length ? `Copy ${wholeWeek ? "the whole week" : "the rest of the week"}` : "Nothing left to copy this week"}</button>
          </div>
        </div>
      )}
    </section>
  );
}

function SlotForm({ slot, acts, busy, onSave, onDelete, onCancel }: {
  slot: Slot; acts: ActivityList; busy: boolean; onSave: (s: Slot) => void; onDelete: (() => void) | undefined; onCancel: () => void;
}) {
  const [title, setTitle] = useState(slot.title);
  const [start, setStart] = useState(slotClock(slot.start));
  const [end, setEnd] = useState(slot.end === 1440 ? "00:00" : slotClock(slot.end));
  const [activityId, setActivityId] = useState(slot.activityId ?? "");
  const [subject, setSubject] = useState(slot.subject ?? BLOCK_SUBJECTS[0]);
  const [note, setNote] = useState(slot.note ?? "");
  const a = activity(activityId, acts.all);
  const asks = !a?.subject && (a?.kind === "revision" || a?.kind === "paper");
  // A deleted activity stays choosable on the slot that already uses it.
  const options = a && !acts.active.some((x) => x.id === a.id) ? [a, ...acts.active] : acts.active;
  return (
    <form className="wt-form" aria-label="Routine slot" onSubmit={(e) => {
      e.preventDefault();
      onSave({ start: fromInput(start, false), end: fromInput(end, true), title: title.trim(), activityId: activityId || null, subject: asks ? subject : a?.subject ?? null, ...(note.trim() ? { note: note.trim() } : {}) });
    }}>
      <label className="wide">Name<input required autoFocus maxLength={MAX_SLOT_TITLE} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label>From<input type="time" required value={start} onChange={(e) => setStart(e.target.value)} /></label>
      <label>To<input type="time" required value={end} onChange={(e) => setEnd(e.target.value)} /></label>
      <label>In your calendar as<select value={activityId} onChange={(e) => setActivityId(e.target.value)}>
        <option value="">Nothing, guide only</option>
        {options.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      </select></label>
      {asks && <label>Subject<select value={subject} onChange={(e) => setSubject(e.target.value)}>{BLOCK_SUBJECTS.map((x) => <option key={x}>{x}</option>)}</select></label>}
      <label className="wide">Note<input maxLength={MAX_SLOT_NOTE} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <div className="wt-actions wide">
        <button className="primary" type="submit" disabled={busy}>Save slot</button>
        <button type="button" onClick={onCancel}>Cancel</button>
        {onDelete && <button type="button" className="danger" disabled={busy} onClick={onDelete}>Delete slot</button>}
      </div>
    </form>
  );
}
