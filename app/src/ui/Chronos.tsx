/**
 * Chronos: plan a day and send blocks to Google Calendar, built to the V1
 * design (D-049, design/v1/). Pick or drag an activity onto a time, check the
 * details, and "Open in Google Calendar" opens a filled-in draft that Dan saves
 * there. Writing straight into the "Entelechy" calendar (D-038) replaces the
 * draft once the sign-in test ends on 6 January (D-039).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ACTIVITIES, activity, addDays, BLOCK_SUBJECTS, blocksOnDay, blockTitle, calendarDayUrl, calendarDraftUrl, londonInstant, minuteOfDay, parseClock, showClock,
  type Activity, type BlockView,
} from "../../../shared/src/chronos";
import { dayKey } from "../../../shared/src/day";
import { newId } from "../../../shared/src/ids";
import { createBlock, deleteBlock, loadBlocks } from "../db/chronos";
import { getMeta, setMeta } from "../db/write";
import { db, sync, useNow } from "../state";
import { Icon } from "./Icon";

const WINDOWS = [
  { label: "06:00 – 13:00", from: 6, to: 13 },
  { label: "10:00 – 17:00", from: 10, to: 17 },
  { label: "14:00 – 21:00", from: 14, to: 21 },
  { label: "17:00 – 24:00", from: 17, to: 24 },
  { label: "All day", from: 0, to: 24 },
] as const;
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
  const [chosen, setChosen] = useState<Activity>(ACTIVITIES[0]!);
  const [subject, setSubject] = useState<string>(BLOCK_SUBJECTS[0]);
  const [startText, setStartText] = useState(() => showClock(Math.min(23 * 60, Math.ceil((minuteOfDay(Date.now()) + 1) / 15) * 15)));
  const [minutes, setMinutes] = useState(ACTIVITIES[0]!.defaultMin);
  // Start on the hours around now: the first window with at least two hours left in it.
  const [win, setWin] = useState(() => {
    const h = Math.floor(minuteOfDay(Date.now()) / 60);
    const i = WINDOWS.findIndex((x) => x.from !== 0 && h >= x.from && h < x.to - 2);
    return i === -1 ? 2 : i;
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);

  const refresh = useCallback(async () => setBlocks(await loadBlocks(db)), []);
  useEffect(() => {
    void refresh();
    void getMeta<string>(db, SUBJECT_KEY).then((s) => s && setSubject(s));
  }, [refresh]);
  useEffect(() => sync.subscribe((s) => s.state === "idle" && void refresh()), [refresh]);

  const pickActivity = (a: Activity) => {
    setChosen(a);
    setMinutes(a.defaultMin);
    setMessage(null);
  };
  const startMin = parseClock(startText);
  const draft = startMin === null ? null : {
    activityId: chosen.id,
    subject: needsSubject(chosen) ? subject : null,
    start: londonInstant(day, startMin),
    end: londonInstant(day, startMin + minutes),
  };

  const send = async () => {
    if (!draft) {
      setMessage("Type the start as HH:MM, for example 18:00.");
      return;
    }
    const id = newId();
    // Open the draft straight from the click, so the browser allows the new tab.
    window.open(calendarDraftUrl({ id, ...draft }), "_blank", "noopener");
    try {
      await createBlock(db, id, draft);
      await refresh();
      sync.soon();
      setMessage(`Added ${blockTitle(draft)} at ${startText}. Press Save in Google Calendar to keep it there.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    }
  };

  const w = WINDOWS[win]!;
  const onDay = useMemo(() => blocksOnDay(blocks, day), [blocks, day]);
  const fromMs = londonInstant(day, w.from * 60);
  const toMs = londonInstant(day, w.to * 60);
  const shown = onDay.filter((b) => b.end > fromMs && b.start < toMs);
  const hidden = onDay.length - shown.length;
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
            <ul className="activities" role="listbox" aria-label="Activities">
              {ACTIVITIES.map((a) => (
                <li key={a.id} role="option" aria-selected={a.id === chosen.id} tabIndex={0} draggable
                  onClick={() => pickActivity(a)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickActivity(a); } }}
                  onDragStart={(e) => { e.dataTransfer.setData("text/x-entelechy-activity", a.id); e.dataTransfer.effectAllowed = "copy"; }}>
                  <span className="grip wide-only" aria-hidden="true">⠿</span>
                  <i style={{ background: a.colour }} aria-hidden="true" />
                  <span className="name">{a.name}</span>
                  <span className="mono wide-only">{a.defaultMin}m</span>
                </li>
              ))}
            </ul>
            <p className="muted small wide-only">Drag to a time or select an activity.</p>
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
                <input aria-label="Start" value={startText} inputMode="numeric" placeholder="18:00" onChange={(e) => setStartText(e.target.value)}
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
        </div>

        <section className="panel dayview" aria-labelledby="day-title">
          <div className="panel-head">
            <div className="row">
              <h2 id="day-title">Day view</h2>
              <span className="cap wide-only">Europe / London　·　15 min grid</span>
            </div>
            <select aria-label="Hours shown" value={win} onChange={(e) => setWin(Number(e.target.value))}>
              {WINDOWS.map((x, i) => <option key={x.label} value={i}>{x.label}</option>)}
            </select>
          </div>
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
              onClick={(e) => { if (e.target === e.currentTarget) { setStartText(showClock(slotAt(e))); setMessage(null); } }}
              onDragOver={(e) => { e.preventDefault(); setDropAt(slotAt(e)); }}
              onDragLeave={() => setDropAt(null)}
              onDrop={(e) => {
                e.preventDefault();
                const a = activity(e.dataTransfer.getData("text/x-entelechy-activity"));
                if (a) pickActivity(a);
                setStartText(showClock(slotAt(e)));
                setDropAt(null);
              }}
            >
              {dropAt !== null && <div className="drop-line" style={{ top: `${(100 * (dropAt - w.from * 60)) / ((w.to - w.from) * 60)}%` }}>{showClock(dropAt)}</div>}
              {shown.map((b) => {
                const a = activity(b.activityId);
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
                        <a href={calendarDraftUrl(b)} target="_blank" rel="noopener noreferrer">Draft again ↗</a>
                        <button className="link" onClick={async () => { await deleteBlock(db, b.id); setSelected(null); await refresh(); sync.soon(); }}>Remove from plan</button>
                      </span>
                    )}
                  </div>
                );
              })}
              {draft && dayKey(draft.start) === day && draft.end > fromMs && draft.start < toMs && (
                <div className="event draft" style={{ ...pos(draft.start, draft.end), "--t": chosen.colour } as React.CSSProperties} aria-hidden="true">
                  <strong>{chosen.name} · Draft</strong>
                  {draft.subject && <span className="muted wide-only">{draft.subject}</span>}
                  <span className="mono end">{showClock(startMin!)} – {showClock((startMin! + minutes) % 1440)}</span>
                </div>
              )}
              {nowMin !== null && nowMin >= w.from * 60 && nowMin <= w.to * 60 && (
                <div className="now-line" style={{ top: `${(100 * (nowMin - w.from * 60)) / ((w.to - w.from) * 60)}%` }} aria-hidden="true" />
              )}
            </div>
          </div>
          {hidden > 0 && <p className="muted small">{hidden} more planned outside these hours.</p>}
          <p className="muted small">Shows what you plan here. Your other Google Calendar events appear once Chronos can sign in (after 6 January).</p>
        </section>
      </div>
    </div>
  );
}
