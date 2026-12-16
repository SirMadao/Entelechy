/**
 * Chronos: plan a day and send blocks to Google Calendar, built to the V1
 * design (D-049, design/v1/). Pick or drag an activity onto a time, check the
 * details, and "Open in Google Calendar" opens a filled-in draft that Dan saves
 * there. Writing straight into the "Entelechy" calendar (D-038) comes with
 * direct Google sign-in. Dan can add and delete his own activities (R10).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ACTIVITIES, activity, ACTIVITY_COLOURS, ACTIVITY_KINDS, addDays, BLOCK_SUBJECTS, blocksOnDay, blockTitle, calendarDayUrl, calendarDraftUrl, londonInstant,
  MAX_ACTIVITY_NAME, minuteOfDay, parseClock, showClock, type Activity, type ActivityKind, type ActivityList, type BlockView,
} from "../../../shared/src/chronos";
import { dayKey } from "../../../shared/src/day";
import { newId } from "../../../shared/src/ids";
import { createActivity, createBlock, deleteActivity, deleteBlock, loadActivities, loadBlocks } from "../db/chronos";
import { getMeta, setMeta } from "../db/write";
import { db, sync, useNow } from "../state";
import { Icon } from "./Icon";

/** The day view shows the whole day and scrolls; this many hours fit at once. */
const VISIBLE_HOURS = 7;
const KIND_TEXT: Record<ActivityKind, string> = { revision: "Revision (asks for a subject)", paper: "Past paper (asks for a subject)", practice: "Practice", other: "Other" };
const DURATIONS = [15, 25, 30, 45, 50, 60, 75, 90, 120, 150, 180];
const SUBJECT_KEY = "chronos.subject";
const needsSubject = (a: Activity) => a.kind === "revision" || a.kind === "paper";

const longDay = (day: string, short = false) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: short ? "short" : "long", year: "numeric", timeZone: "UTC" });

export function Chronos() {
  const now = useNow(30_000);
  const today = dayKey(now);
  const [day, setDay] = useState(today);
  const [blocks, setBlocks] = useState<BlockView[]>([]);
  const [acts, setActs] = useState<ActivityList>({ active: [...ACTIVITIES], all: [...ACTIVITIES] });
  const [chosenId, setChosenId] = useState<string>(ACTIVITIES[0]!.id);
  const [subject, setSubject] = useState<string>(BLOCK_SUBJECTS[0]);
  const [startText, setStartText] = useState(() => showClock(Math.min(23 * 60, Math.ceil((minuteOfDay(Date.now()) + 1) / 15) * 15)));
  const [minutes, setMinutes] = useState(ACTIVITIES[0]!.defaultMin);
  // The draft shows only once Dan has picked a time, and one tap clears it.
  const [draftOn, setDraftOn] = useState(false);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    setBlocks(await loadBlocks(db));
    setActs(await loadActivities(db));
  }, []);
  useEffect(() => {
    void refresh();
    void getMeta<string>(db, SUBJECT_KEY).then((s) => s && setSubject(s));
  }, [refresh]);
  useEffect(() => sync.subscribe((s) => s.state === "idle" && void refresh()), [refresh]);

  const chosen = activity(chosenId, acts.active) ?? acts.active[0] ?? ACTIVITIES[0]!;
  const pickActivity = (a: Activity) => {
    setChosenId(a.id);
    setMinutes(a.defaultMin);
    setMessage(null);
  };
  const startMin = parseClock(startText);
  const draft = startMin === null || !draftOn ? null : {
    activityId: chosen.id,
    subject: needsSubject(chosen) ? subject : null,
    start: londonInstant(day, startMin),
    end: londonInstant(day, startMin + minutes),
  };

  const send = async () => {
    if (startMin === null) {
      setMessage("Type the start as HH:MM, for example 18:00.");
      return;
    }
    const body = {
      activityId: chosen.id,
      subject: needsSubject(chosen) ? subject : null,
      start: londonInstant(day, startMin),
      end: londonInstant(day, startMin + minutes),
    };
    const id = newId();
    // Open the draft straight from the click, so the browser allows the new tab.
    window.open(calendarDraftUrl({ id, ...body }, acts.all), "_blank", "noopener");
    try {
      await createBlock(db, id, body);
      setDraftOn(false);
      await refresh();
      sync.soon();
      setMessage(`Added ${blockTitle(body, acts.all)} at ${startText}. Press Save in Google Calendar to keep it there.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    }
  };

  const w = { from: 0, to: 24 };
  const onDay = useMemo(() => blocksOnDay(blocks, day), [blocks, day]);
  const fromMs = londonInstant(day, w.from * 60);
  const toMs = londonInstant(day, w.to * 60);
  const shown = onDay.filter((b) => b.end > fromMs && b.start < toMs);
  const span = toMs - fromMs;
  const pos = (start: number, end: number) => ({
    top: `${(100 * (Math.max(start, fromMs) - fromMs)) / span}%`,
    height: `${(100 * (Math.min(end, toMs) - Math.max(start, fromMs))) / span}%`,
  });
  /** The 15-minute slot under a pointer on the track. */
  const slotAt = (e: React.MouseEvent | React.DragEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const m = w.from * 60 + ((e.clientY - r.top) / r.height) * (w.to - w.from) * 60;
    return Math.max(w.from * 60, Math.min(w.to * 60 - 15, Math.floor(m / 15) * 15));
  };
  const nowMin = day === today ? minuteOfDay(now) : null;
  const setStart = (min: number) => { setStartText(showClock(min)); setDraftOn(true); setMessage(null); };

  // Open each day on the hours that matter: an hour before now today, else 08:00.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const hour = day === today ? Math.max(0, Math.floor(minuteOfDay(Date.now()) / 60) - 1) : 8;
    el.scrollTop = (el.scrollHeight * hour) / 24;
  }, [day, today]);

  // Plans on the coming days, to jump to.
  const upcoming = useMemo(() => {
    const from = londonInstant(addDays(day, 1), 0);
    const to = londonInstant(addDays(day, 8), 0);
    return blocks.filter((b) => !b.deleted && b.start >= from && b.start < to);
  }, [blocks, day]);

  return (
    <div className="chronos">
      <section className="strip day-strip" aria-label="Day">
        <button className="square" aria-label="Previous day" onClick={() => setDay(addDays(day, -1))}>‹</button>
        <strong className="day-name" data-testid="day">{longDay(day)}</strong>
        {day !== today && <button className="link" onClick={() => setDay(today)}>Today</button>}
        <a className="gcal end" href={calendarDayUrl(day)} target="_blank" rel="noopener noreferrer">
          <Icon name="chronos" /><span className="wide-only">Google Calendar · </span>Preview
        </a>
        <button className="square" aria-label="Next day" onClick={() => setDay(addDays(day, 1))}>›</button>
      </section>

      <div className="chronos-grid">
        <div>
          <section className="panel acts" aria-labelledby="acts-title">
            <div className="panel-head wide-only"><h2 id="acts-title">Activities</h2></div>
            <ul className={`activities${editing ? " editing" : ""}`} role="listbox" aria-label="Activities">
              {acts.active.map((a) => (
                <li key={a.id} role="option" aria-selected={a.id === chosen.id} tabIndex={0} draggable={!editing}
                  onClick={() => pickActivity(a)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickActivity(a); } }}
                  onDragStart={(e) => { e.dataTransfer.setData("text/x-entelechy-activity", a.id); e.dataTransfer.effectAllowed = "copy"; }}>
                  <span className="grip wide-only" aria-hidden="true">⠿</span>
                  <i style={{ background: a.colour }} aria-hidden="true" />
                  <span className="name">{a.name}</span>
                  <span className="mono wide-only">{a.defaultMin}m</span>
                  {editing && acts.active.length > 1 && (
                    <button className="remove" aria-label={`Delete ${a.name}`} title="Delete this activity"
                      onClick={async (e) => {
                        e.stopPropagation();
                        await deleteActivity(db, a.id);
                        await refresh();
                        sync.soon();
                      }}>×</button>
                  )}
                </li>
              ))}
            </ul>
            {adding && <NewActivity onCancel={() => setAdding(false)} onSave={async (body) => {
              const id = await createActivity(db, body);
              setAdding(false);
              await refresh();
              setChosenId(id);
              setMinutes(body.defaultMin);
              sync.soon();
            }} />}
            <div className="row act-tools">
              {!adding && <button onClick={() => { setAdding(true); setEditing(false); }}>+ New activity</button>}
              <button className="link" onClick={() => { setEditing(!editing); setAdding(false); }}>{editing ? "Done" : "Delete activities"}</button>
            </div>
            <p className="muted small wide-only">{editing ? "Deleting an activity keeps the blocks you already planned with it." : "Drag to a time or select an activity."}</p>
          </section>

          <section className="panel" aria-labelledby="new-title">
            <div className="panel-head"><h2 id="new-title">New event / {chosen.name}</h2></div>
            {needsSubject(chosen) && (
              <label className="field">
                <span className="cap wide-only">Subject</span>
                <select aria-label="Subject" value={subject} onChange={(e) => { setSubject(e.target.value); void setMeta(db, SUBJECT_KEY, e.target.value); }}>
                  {BLOCK_SUBJECTS.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
            )}
            <div className="two">
              <label className="field">
                <span className="cap">Start</span>
                <input aria-label="Start" value={startText} inputMode="numeric" placeholder="18:00" onChange={(e) => { setStartText(e.target.value); setDraftOn(true); }}
                  onBlur={() => startMin !== null && setStartText(showClock(startMin))} aria-invalid={startMin === null} />
              </label>
              <label className="field">
                <span className="cap">Duration</span>
                <select aria-label="Duration" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
                  {[...new Set([...DURATIONS, chosen.defaultMin])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m} min</option>)}
                </select>
              </label>
            </div>
            <button className="primary full" onClick={() => void send()}>Open in Google Calendar ↗</button>
            <p className="muted small" role="status">{message ?? "Save the event in Google Calendar."}</p>
          </section>

          {upcoming.length > 0 && (
            <section className="panel" aria-labelledby="up-title">
              <div className="panel-head"><h2 id="up-title">Coming up</h2></div>
              <ul className="upcoming">
                {upcoming.map((b) => {
                  const d = dayKey(b.start);
                  return (
                    <li key={b.id}>
                      <button className="link" onClick={() => setDay(d)}>{longDay(d, true).replace(/ \d{4}$/, "")}</button>
                      <span className="mono">{showClock(minuteOfDay(b.start))}</span>
                      <span>{blockTitle(b, acts.all)}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>

        <section className="panel dayview" aria-labelledby="day-title">
          <div className="panel-head">
            <div className="row">
              <h2 id="day-title">Day view</h2>
              <span className="cap wide-only">Europe / London　·　15 min grid</span>
            </div>
            <span className="muted small">Scroll for the rest of the day</span>
          </div>
          <div className="day-scroll" ref={scroller} style={{ "--visible": VISIBLE_HOURS } as React.CSSProperties} data-testid="day-scroll">
          <div className="timeline" style={{ "--hours": w.to - w.from } as React.CSSProperties}>
            <div className="hours" aria-hidden="true">
              {Array.from({ length: w.to - w.from + 1 }, (_, i) => <span key={i} style={{ top: `${(100 * i) / (w.to - w.from)}%` }}>{showClock((w.from + i) * 60)}</span>)}
              {nowMin !== null && nowMin >= w.from * 60 && nowMin <= w.to * 60 && (
                <span className="gold" style={{ top: `${(100 * (nowMin - w.from * 60)) / ((w.to - w.from) * 60)}%` }}>{showClock(nowMin)}</span>
              )}
            </div>
            <div
              className={`track${dropAt !== null ? " over" : ""}`}
              data-testid="track"
              onClick={(e) => { if (e.target === e.currentTarget) setStart(slotAt(e)); }}
              onDragOver={(e) => { e.preventDefault(); setDropAt(slotAt(e)); }}
              onDragLeave={() => setDropAt(null)}
              onDrop={(e) => {
                e.preventDefault();
                const a = activity(e.dataTransfer.getData("text/x-entelechy-activity"), acts.active);
                if (a) pickActivity(a);
                setStart(slotAt(e));
                setDropAt(null);
              }}
            >
              {dropAt !== null && <div className="drop-line" style={{ top: `${(100 * (dropAt - w.from * 60)) / ((w.to - w.from) * 60)}%` }}>{showClock(dropAt)}</div>}
              {shown.map((b) => {
                const a = activity(b.activityId, acts.all);
                const open = selected === b.id;
                return (
                  <div key={b.id} className={`event${open ? " open" : ""}`} style={{ ...pos(b.start, b.end), "--t": a?.colour ?? "#51deff" } as React.CSSProperties}
                    role="button" tabIndex={0} aria-expanded={open} onClick={() => setSelected(open ? null : b.id)}
                    onKeyDown={(e) => { if (e.key === "Enter") setSelected(open ? null : b.id); }}>
                    <strong>{a?.name ?? "Plan"}</strong>
                    {b.subject && <span className="muted wide-only">{b.subject}</span>}
                    <span className="mono end">{showClock(minuteOfDay(b.start))} – {showClock(minuteOfDay(b.end))}</span>
                    {open && (
                      <span className="event-actions" onClick={(e) => e.stopPropagation()}>
                        <a href={calendarDraftUrl(b, acts.all)} target="_blank" rel="noopener noreferrer">Draft again ↗</a>
                        <button className="link" onClick={async () => { await deleteBlock(db, b.id); setSelected(null); await refresh(); sync.soon(); }}>Remove from plan</button>
                      </span>
                    )}
                  </div>
                );
              })}
              {draft && dayKey(draft.start) === day && draft.end > fromMs && draft.start < toMs && (
                <div className="event draft" style={{ ...pos(draft.start, draft.end), "--t": chosen.colour } as React.CSSProperties}>
                  <strong>{chosen.name} · Draft</strong>
                  {draft.subject && <span className="muted wide-only">{draft.subject}</span>}
                  <span className="mono end">{showClock(startMin!)} – {showClock((startMin! + minutes) % 1440)}</span>
                  <button className="clear-draft" aria-label="Clear draft" title="Clear draft" onClick={() => setDraftOn(false)}>×</button>
                </div>
              )}
              {nowMin !== null && nowMin >= w.from * 60 && nowMin <= w.to * 60 && (
                <div className="now-line" style={{ top: `${(100 * (nowMin - w.from * 60)) / ((w.to - w.from) * 60)}%` }} aria-hidden="true" />
              )}
            </div>
          </div>
          </div>
          <p className="muted small">Shows what you plan here. Your other Google Calendar events will appear here once you connect Google.</p>
        </section>
      </div>
    </div>
  );
}

function NewActivity({ onSave, onCancel }: { onSave: (a: { name: string; colour: string; kind: ActivityKind; defaultMin: number }) => Promise<void>; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [colour, setColour] = useState<string>(ACTIVITY_COLOURS[0]);
  const [kind, setKind] = useState<ActivityKind>("other");
  const [mins, setMins] = useState(30);
  const clean = name.trim();
  return (
    <form className="new-activity" aria-label="New activity" onSubmit={(e) => { e.preventDefault(); if (clean) void onSave({ name: clean, colour, kind, defaultMin: mins }); }}>
      <label className="field">
        <span className="cap">Name</span>
        <input aria-label="Activity name" value={name} maxLength={MAX_ACTIVITY_NAME} placeholder="Reading" autoFocus onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="swatches" role="radiogroup" aria-label="Colour">
        {ACTIVITY_COLOURS.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={c === colour} aria-label={`Colour ${c}`} style={{ background: c }} onClick={() => setColour(c)} />
        ))}
      </div>
      <div className="two">
        <label className="field">
          <span className="cap">Kind</span>
          <select aria-label="Kind" value={kind} onChange={(e) => setKind(e.target.value as ActivityKind)}>
            {ACTIVITY_KINDS.map((k) => <option key={k} value={k}>{KIND_TEXT[k]}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="cap">Usual length</span>
          <select aria-label="Usual length" value={mins} onChange={(e) => setMins(Number(e.target.value))}>
            {DURATIONS.map((m) => <option key={m} value={m}>{m} min</option>)}
          </select>
        </label>
      </div>
      <div className="row">
        <button className="primary" type="submit" disabled={!clean}>Add activity</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
