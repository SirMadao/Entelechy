/**
 * Observatory's graphs of how long Dan studied (D-081): a year of days, each
 * day's sessions, where the time went, the 168-hour week and hours by month.
 * The figures come from shared/src/focus-graphs.ts. Every graph also prints
 * its values, or offers them as a table.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { activity, addDays, BLOCK_SUBJECTS, mondayOf } from "../../../shared/src/chronos";
import {
  addMonths, between, byDay, focusPieces, graphColours, graphDay, monthly, NO_SUBJECT, shares, timeline, totalMs, weekHours, yearWeeks,
  type GraphGroup, type GraphInput, type Piece,
} from "../../../shared/src/focus-graphs";
import { hours } from "../../../shared/src/observatory";
import { setSubject } from "../db/timer";
import { db, sync } from "../state";
import { timeOfDay } from "./format";
import { Panel } from "./ObservatoryCharts";
import "./ObservatoryGraphs.css";

const date = (day: string, opts: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });
const rowDate = (day: string) => date(day, { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
const monthName = (month: string, opts: Intl.DateTimeFormatOptions = { month: "long", year: "numeric" }) => date(`${month}-01`, opts);
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
/** A session under a minute still happened. */
const time = (ms: number) => (ms > 0 && ms < 60_000 ? "<1m" : hours(ms));
const percent = (part: number, whole: number) => { const n = (100 * part) / whole; return n > 0 && n < 1 ? "<1%" : `${Math.round(n)}%`; };

export interface Graphs { input: GraphInput; all: Piece[]; focus: Piece[]; colours: Map<string, string>; today: string }
export function useGraphs(input: GraphInput): Graphs {
  return useMemo(() => {
    const all = focusPieces(input);
    return { input, all, focus: all.filter((p) => p.focus), colours: graphColours(all, input.activities), today: graphDay(input.now) };
  }, [input]);
}

/* ---------- controls ---------- */

function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div className="og-choice" role="group" aria-label={label}>
      {options.map(([v, text]) => <button key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  );
}
const GROUPS = [["subject", "By subject"], ["kind", "By kind"]] as const;

function Step({ label, text, onBack, onNext }: { label: string; text: string; onBack: (() => void) | null; onNext: (() => void) | null }) {
  return (
    <div className="og-step" role="group" aria-label={label}>
      <button aria-label={`${label} before`} disabled={!onBack} onClick={onBack ?? undefined}>‹</button>
      <strong aria-live="polite">{text}</strong>
      <button aria-label={`${label} after`} disabled={!onNext} onClick={onNext ?? undefined}>›</button>
    </div>
  );
}

/** A panel that can show its figures as a graph or a table. */
function GraphPanel({ title, note, children, table }: { title: string; note: string; children: ReactNode; table: { head: string[]; rows: string[][] } }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Panel wide title={title} side={<Choice label={`Show ${title} as`} value={asTable ? "table" : "graph"} options={[["graph", "Graph"], ["table", "Table"]]} onChange={(v) => setAsTable(v === "table")} />}>
      <p>{note}</p>
      {!asTable ? children : table.rows.length === 0 ? <p>Nothing logged here yet.</p> : (
        <div className="og-table"><table>
          <thead><tr>{table.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{table.rows.map((r) => <tr key={r.join()}><th scope="row">{r[0]}</th>{r.slice(1).map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
        </table></div>
      )}
    </Panel>
  );
}

function Key({ names, colours }: { names: string[]; colours: Map<string, string> }) {
  return <ul className="og-key">{names.map((n) => <li key={n}><i style={{ background: colours.get(n) }} />{n}</li>)}</ul>;
}

/* ---------- the year ---------- */

const WEEKDAYS = ["Mon", "", "Wed", "", "Fri", "", "Sun"];

export function YearPanel({ g, side }: { g: Graphs; side?: ReactNode }) {
  const thisYear = Number(g.today.slice(0, 4));
  const first = Number((g.focus[0]?.day ?? g.today).slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [picked, setPicked] = useState<string | null>(null);
  const days = useMemo(() => byDay(g.focus), [g.focus]);
  const weeks = useMemo(() => yearWeeks(year), [year]);
  const mine = [...days].filter(([d]) => d.startsWith(String(year)));
  // Colour by the busiest day, but a year of short days doesn't all turn bright.
  const most = Math.max(2 * 3_600_000, ...mine.map(([, ms]) => ms));
  const level = (ms: number) => (ms <= 0 ? 0 : Math.max(1, Math.ceil((5 * ms) / most)));
  const scroller = useRef<HTMLDivElement>(null);
  // On a phone the year is wider than the screen, so it opens at today.
  useEffect(() => {
    const box = scroller.current;
    const now = box?.querySelector<HTMLElement>("[data-today]");
    if (box) box.scrollLeft = now ? now.offsetLeft - box.clientWidth + 40 : 0;
  }, [year]);
  const pick = (e: React.SyntheticEvent) => { const d = (e.target as HTMLElement).dataset.day; if (d) setPicked(d); };
  return (
    <Panel wide title="Your year in focus" side={first < thisYear
      ? <label className="og-year">Year <select value={year} onChange={(e) => { setYear(Number(e.target.value)); setPicked(null); }}>{Array.from({ length: thisYear - first + 1 }, (_, i) => thisYear - i).map((y) => <option key={y}>{y}</option>)}</select></label>
      : String(year)}>
      <h3 data-testid="year-total">{plural(mine.length, "active day")} · {time(mine.reduce((n, [, ms]) => n + ms, 0))}</h3>
      <div className="og-year-box" ref={scroller} role="img" aria-label={`Focus on each day of ${year}. ${plural(mine.length, "active day")}. The figures are in the timelines table.`}>
        <div className="og-year-days" onPointerOver={pick} onClick={pick}>
          <div className="og-weekdays" aria-hidden="true"><b />{WEEKDAYS.map((d, i) => <span key={i}>{d}</span>)}</div>
          {weeks.map((w, i) => {
            const starts = w.find((d) => d?.endsWith("-01"));
            return (
              <div key={i}>
                <b>{starts && monthName(starts.slice(0, 7), { month: "short" })}</b>
                {w.map((d, k) => (d ? <i key={k} data-day={d} data-level={level(days.get(d) ?? 0)} data-future={d > g.today || undefined} data-today={d === g.today || undefined} data-on={d === picked || undefined} /> : <i key={k} data-none />))}
              </div>
            );
          })}
        </div>
      </div>
      <div className="og-year-foot">
        <span aria-live="polite">{picked ? `${rowDate(picked)} · ${picked > g.today ? "still to come" : days.has(picked) ? time(days.get(picked)!) : "no focus logged"}` : "Point at or tap a day to see its time."}</span>
        <span className="og-scale" aria-hidden="true">Less {[0, 1, 2, 3, 4, 5].map((l) => <i key={l} data-level={l} />)} More</span>
      </div>
      {side}
    </Panel>
  );
}

/* ---------- each day ---------- */

function Timelines({ g }: { g: Graphs }) {
  const now = g.today.slice(0, 7);
  const [month, setMonth] = useState(now);
  const rows = useMemo(() => timeline(g.focus, month, g.today), [g, month]);
  const active = rows.filter((r) => r.ms > 0);
  const total = active.reduce((n, r) => n + r.ms, 0);
  return (
    <GraphPanel title="Timelines" note="Each day of the month, from 04:00 to 04:00."
      table={{ head: ["Day", "Sessions", "Focus"], rows: active.map((r) => [rowDate(r.day), r.bars.map((b) => `${timeOfDay(b.from)}–${timeOfDay(b.to)} ${b.subject}`).join(", "), time(r.ms)]) }}>
      <div className="og-controls">
        <Step label="Month" text={monthName(month)} onBack={() => setMonth(addMonths(month, -1))} onNext={month < now ? () => setMonth(addMonths(month, 1)) : null} />
        <span className="og-sum">{active.length ? `${time(total)} on ${plural(active.length, "active day")} · ${time(total / rows.length)} a day on average` : "No focus logged this month."}</span>
      </div>
      <div className="og-lines">
        <div className="og-axis" aria-hidden="true">{["04:00", "08:00", "12:00", "16:00", "20:00", "00:00", "04:00"].map((t, i) => <span key={i} style={{ left: `${(100 * i) / 6}%` }}>{t}</span>)}</div>
        <ol>
          {rows.map((r) => (
            <li key={r.day} data-on={r.ms > 0 || undefined}>
              <time dateTime={r.day}>{rowDate(r.day)}</time>
              <div>{r.bars.map((b) => <i key={`${b.sessionId}${b.from}`} title={`${timeOfDay(b.from)}–${timeOfDay(b.to)} · ${b.subject}`} style={{ left: `${100 * b.left}%`, width: `${100 * b.width}%`, background: g.colours.get(b.subject) }} />)}</div>
              <b>{r.ms ? time(r.ms) : "–"}</b>
            </li>
          ))}
        </ol>
      </div>
      {active.length > 0 && <Key names={shares(active.flatMap((r) => r.bars), "subject").map((s) => s.name)} colours={g.colours} />}
    </GraphPanel>
  );
}

/* ---------- where the time went ---------- */

const RANGES = [["7", "7 days"], ["14", "14 days"], ["30", "30 days"], ["365", "Year"], ["all", "All time"]] as const;
const LOG_ROWS = 8;

function Insights({ g }: { g: Graphs }) {
  const [range, setRange] = useState<(typeof RANGES)[number][0]>("7");
  const [by, setBy] = useState<GraphGroup>("subject");
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mine = range === "all" ? g.focus : between(g.focus, addDays(g.today, 1 - Number(range)), g.today);
  const rows = shares(mine, by);
  const total = totalMs(mine);
  const days = byDay(mine).size;
  const bySession = new Map<string, Piece[]>();
  for (const p of mine) bySession.set(p.sessionId, [...(bySession.get(p.sessionId) ?? []), p]);
  const log = [...bySession].reverse();
  const byId = new Map(g.input.sessions.map((s) => [s.id, s]));
  const save = async (id: string, subject: string | null) => {
    setError(null);
    try { await setSubject(db, id, subject); sync.soon(); } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
  };
  return (
    <Panel wide title="Study insights">
      <p>Where your focus went.</p>
      <div className="og-controls">
        <Choice label="Range" value={range} options={RANGES} onChange={(r) => { setRange(r); setMore(false); }} />
        <Choice label="Group insights" value={by} options={GROUPS} onChange={setBy} />
      </div>
      {total <= 0 ? <p className="og-none">No focus logged in this range.</p> : <>
        <h3 data-testid="insights-total">{time(total)} <small>across {plural(log.length, "session")} on {plural(days, "day")}</small></h3>
        <div className="og-stack" aria-hidden="true">{rows.map((r) => <i key={r.name} style={{ flexGrow: r.ms, background: g.colours.get(r.name) }} />)}</div>
        <ul className="og-shares" aria-label="Focus by share">
          {rows.map((r) => (
            <li key={r.name}><span>{r.name}</span><div aria-hidden="true"><i style={{ width: `${(100 * r.ms) / rows[0]!.ms}%`, background: g.colours.get(r.name) }} /></div><b>{time(r.ms)}</b><small>{percent(r.ms, total)}</small></li>
          ))}
        </ul>
        <h4>Session log</h4>
        <ul className="og-log" aria-label="Session log">
          {(more ? log : log.slice(0, LOG_ROWS)).map(([id, parts]) => {
            const s = byId.get(id)!;
            const kind = s.activityId ? activity(s.activityId, g.input.activities)?.kind : "revision";
            const names = [...new Set(parts.map((p) => p.subject))];
            const start = parts[0]!.from;
            return (
              <li key={id}>
                <i style={{ background: g.colours.get(names[0]!) }} aria-hidden="true" />
                <span>{rowDate(parts[0]!.day)}<small>{timeOfDay(start)}–{timeOfDay(parts[parts.length - 1]!.to)}</small></span>
                {kind === "revision" || kind === "paper" ? (
                  <select aria-label={`Subject for ${rowDate(parts[0]!.day)} ${timeOfDay(start)}`} value={s.subject ?? ""} onChange={(e) => void save(id, e.target.value || null)}>
                    <option value="">{s.subject ? NO_SUBJECT : names.join(", ")}</option>
                    {BLOCK_SUBJECTS.map((x) => <option key={x}>{x}</option>)}
                  </select>
                ) : <span>{names.join(", ")}</span>}
                <b>{time(totalMs(parts))}</b>
              </li>
            );
          })}
        </ul>
        {error && <p className="error" role="alert">{error}</p>}
        {log.length > LOG_ROWS && <button className="og-more" onClick={() => setMore(!more)}>{more ? "Show fewer" : `Show all ${log.length} sessions`}</button>}
        <p className="obs-note">Choose a subject here for any past session that hasn’t got one.</p>
      </>}
    </Panel>
  );
}

/* ---------- the 168-hour week ---------- */

function Week({ g }: { g: Graphs }) {
  const thisMonday = mondayOf(g.today);
  const [back, setBack] = useState(0);
  const [by, setBy] = useState<GraphGroup>("kind");
  const monday = addDays(thisMonday, -7 * back);
  const w = weekHours(g.all, monday, by, g.input.now, g.input.nights);
  const parts = [
    ...w.shares.map((s) => ({ ...s, colour: g.colours.get(s.name)! })),
    { name: "Sleep", ms: w.sleep, colour: "#4f6fd8" },
    { name: "In bed", ms: w.bed, colour: "#3d559e" },
    { name: "Untracked", ms: w.untracked, colour: "#2b4a62" },
    { name: "Still to come", ms: w.left, colour: "#12263a" },
  ].filter((p) => p.ms > 0);
  let at = 0;
  return (
    <GraphPanel title="Your 168-hour week" note={g.input.nights?.length ? "Every hour of the week, with sleep from your iPhone." : "Every hour of the week. Sleep counts as untracked until your iPhone sends it: set that up in Device and data."}
      table={{ head: ["", "Time", "Share"], rows: parts.map((p) => [p.name, time(p.ms), percent(p.ms, w.total)]) }}>
      <div className="og-controls">
        <Step label="Week" text={`${rowDate(monday)} – ${rowDate(addDays(monday, 6))}`} onBack={() => setBack(back + 1)} onNext={back ? () => setBack(back - 1) : null} />
        <Choice label="Group the week" value={by} options={GROUPS} onChange={setBy} />
      </div>
      <div className="og-week">
        <div className="og-dial">
          <svg viewBox="0 0 200 200" fill="none" aria-hidden="true">
            <circle cx="100" cy="100" r="97" stroke="var(--line-control)" />
            <circle cx="100" cy="100" r="91" stroke="var(--accent)" strokeWidth="5" pathLength="168" strokeDasharray=".35 .65" opacity=".45" />
            <g transform="rotate(-90 100 100)">
              {parts.map((p) => {
                const share = (100 * p.ms) / w.total;
                const arc = <circle key={p.name} cx="100" cy="100" r="75" stroke={p.colour} strokeWidth="19" pathLength="100" strokeDasharray={`${share} ${100 - share}`} strokeDashoffset={-at} />;
                at += share;
                return arc;
              })}
            </g>
            <circle cx="100" cy="100" r="60" stroke="var(--accent)" strokeWidth="3" pathLength="84" strokeDasharray=".4 .6" opacity=".35" />
          </svg>
          <div><strong data-testid="week-tracked">{time(w.tracked)}</strong><span>of {Math.round(w.total / 3_600_000)}h timed</span></div>
        </div>
        <ul>{parts.map((p) => <li key={p.name}><i style={{ background: p.colour }} aria-hidden="true" /><span>{p.name}</span><b>{time(p.ms)}</b><small>{percent(p.ms, w.total)}</small></li>)}</ul>
      </div>
    </GraphPanel>
  );
}

/* ---------- months ---------- */

const MONTHS = [[6, "6 months"], [12, "12 months"], [24, "24 months"]] as const;

function Months({ g }: { g: Graphs }) {
  const [count, setCount] = useState<6 | 12 | 24>(12);
  const [by, setBy] = useState<GraphGroup>("subject");
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const { months, lines } = useMemo(() => monthly(g.focus, by, g.today, count), [g, by, count]);
  const shown = lines.filter((l) => !hidden.has(l.name));
  const most = Math.max(...shown.flatMap((l) => l.ms), 3_600_000) / 3_600_000;
  // Round steps: 0.5, 1, 2, 5, 10, 20, 50 hours, for four lines at most.
  const step = [0.5, 1, 2, 5, 10, 20, 50, 100].find((s) => most / s <= 4) ?? 200;
  const top = Math.ceil(most / step) * step;
  const x = (i: number) => (100 * (i + 0.5)) / count;
  const y = (ms: number) => 100 - (100 * ms) / 3_600_000 / top;
  const short = (m: string) => monthName(m, { month: "short" });
  const toggle = (name: string) => setHidden((old) => { const next = new Set(old); if (!next.delete(name)) next.add(name); return next; });
  return (
    <GraphPanel title="Monthly development" note="Hours of focus each month."
      table={{ head: ["Month", ...lines.map((l) => l.name), "All"], rows: lines.length ? months.map((m, i) => [monthName(m), ...lines.map((l) => time(l.ms[i]!)), time(lines.reduce((n, l) => n + l.ms[i]!, 0))]).reverse() : [] }}>
      <div className="og-controls">
        <Choice label="Months" value={count} options={MONTHS} onChange={setCount} />
        <Choice label="Group months" value={by} options={GROUPS} onChange={setBy} />
      </div>
      {lines.length === 0 ? <p className="og-none">No focus logged in these months.</p> : <>
        <div className="og-toggles" role="group" aria-label="Lines shown">
          {lines.map((l) => <button key={l.name} aria-pressed={!hidden.has(l.name)} onClick={() => toggle(l.name)}><i style={{ background: g.colours.get(l.name) }} />{l.name}</button>)}
        </div>
        <figure className="og-months" aria-label="Focus each month. The figures are in the table.">
          <div className="obs-scale" aria-hidden="true">{Array.from({ length: Math.round(top / step) + 1 }, (_, i) => <span key={i} style={{ bottom: `${(100 * i * step) / top}%` }}>{i * step}h</span>)}</div>
          <div className="og-plot">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {shown.map((l) => <polyline key={l.name} points={l.ms.map((ms, i) => `${x(i)},${y(ms)}`).join(" ")} stroke={g.colours.get(l.name)} vectorEffect="non-scaling-stroke" />)}
            </svg>
            {shown.flatMap((l) => l.ms.map((ms, i) => <i key={`${l.name}${i}`} title={`${monthName(months[i]!)} · ${l.name} · ${time(ms)}`} data-zero={ms <= 0 || undefined} style={{ left: `${x(i)}%`, top: `${y(ms)}%`, background: g.colours.get(l.name) }} />))}
          </div>
          <ol aria-hidden="true" data-count={count}>{months.map((m) => <li key={m}>{short(m)}{(m.endsWith("-01") || m === months[0]) && count > 6 && <small>{m.slice(0, 4)}</small>}</li>)}</ol>
        </figure>
      </>}
    </GraphPanel>
  );
}

export function GraphsScreen({ g }: { g: Graphs }) {
  return (
    <div className="obs-grid og">
      <YearPanel g={g} />
      <Timelines g={g} />
      <Insights g={g} />
      <Week g={g} />
      <Months g={g} />
      <p className="obs-wide obs-note">A day runs from 04:00 to 04:00, as in Sanctuary, so its total can differ from the Focus screen after a late night. Gym, stretches and reading are timed but don’t count as focus.</p>
    </div>
  );
}
