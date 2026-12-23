/**
 * Observatory's panels and charts. Every chart prints its values as text, so
 * colour and length are never the only way to read one.
 */
import type { ReactNode } from "react";
import { showClock } from "../../../shared/src/chronos";
import { hours } from "../../../shared/src/observatory";

export type Tone = "cyan" | "gold" | "violet" | "green" | "dim";

export function Panel({ title, n, side, wide, children }: { title: string; n?: string; side?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <section className={wide ? "panel obs-wide" : "panel"} aria-label={title}>
      <div className="panel-head"><h2>{n && <span>{n}</span>}{title}</h2>{side && (typeof side === "string" ? <span className="mono">{side}</span> : side)}</div>
      {children}
    </section>
  );
}

/** A panel's one next step. */
export function Go({ text, href, go, onGo }: { text: string; href: string; go: string; onGo?: () => void }) {
  return <div className="obs-go"><p>{text}</p><a className="button" href={href} onClick={onGo}>{go} →</a></div>;
}

/** Something there isn't enough evidence for: what is known, and the next useful record. */
export interface ThinRow { title: string; have?: number; need?: number; unit?: string; note?: string; text: string; href: string; go: string; onGo?: () => void }

export function Thin({ row: r }: { row: ThinRow }) {
  return (
    <div className="obs-thin empty-state">
      <div>
        <h3>{r.title}</h3>
        <b className="cyan mono">{r.need ? `${r.have} of ${r.need} ${r.unit}` : r.note}</b>
        {r.need && <div className="obs-steps" aria-hidden="true">{Array.from({ length: r.need }, (_, i) => <i key={i} data-on={i < r.have! || undefined} />)}</div>}
      </div>
      <p>{r.text}</p>
      <a className="button" href={r.href} onClick={r.onGo}>{r.go} →</a>
    </div>
  );
}

export function ThinPanel({ title, rows }: { title: string; rows: ThinRow[] }) {
  return (
    <Panel wide title={title} side="Early records">
      <h3 className="big">Not enough data yet</h3>
      <p>Here’s what you’ve logged and what would make a comparison useful.</p>
      {rows.map((r) => <Thin key={r.title} row={r} />)}
    </Panel>
  );
}

export function Bars({ label, rows, stacked }: { label: string; rows: { label: string; share: number; value: string; tone: Tone }[]; stacked?: boolean }) {
  return (
    <ul className={stacked ? "obs-bars stacked" : "obs-bars"} aria-label={label}>
      {rows.map((r) => (
        <li key={r.label} data-tone={r.tone}><span>{r.label}</span><div aria-hidden="true"><i style={{ width: `${100 * Math.min(1, r.share)}%` }} /></div><b>{r.value}</b></li>
      ))}
    </ul>
  );
}

const HOUR = 3_600_000;
/** How much of a chart's height a printed figure needs. */
const FIGURE_SHARE = 0.14;
/** `hours` cut short enough to fit a column on a phone: "3h40", "4h", "45m" or "0". */
const inHours = (ms: number) => (ms < 60_000 ? "0" : hours(ms).replace(/^(\d+h) (\d+)m$/, "$1$2"));

/** One column a day (or a two-hour window), with an optional gold line for the plan. */
export function WeekColumns({ label, days, plain, legend, training }: {
  label: string;
  days: { name: string; ms: number; target?: number; future?: boolean; /** Nothing was logged, which is not the same as none. */ unlogged?: boolean; tone?: Tone }[];
  /** No scale at the side. */
  plain?: boolean;
  legend?: boolean;
  training?: boolean;
}) {
  const most = Math.max(...days.map((d) => Math.max(d.ms, d.target ?? 0)));
  const step = Math.max(1, Math.ceil(most / HOUR / 4));
  const top = Math.max(1, Math.ceil(most / HOUR / step)) * step;
  const at = (ms: number) => `${(100 * ms) / (plain ? Math.max(most, 1) : top * HOUR)}%`;
  return (
    <figure className={plain ? "obs-columns plain" : "obs-columns"} aria-label={label}>
      {legend && <figcaption className="obs-key"><i data-tone="cyan" />Actual hours<i data-tone="gold" />Planned hours</figcaption>}
      {training && <figcaption className="obs-key"><i data-tone="cyan" />Training logged<i data-tone="violet" />No training logged</figcaption>}
      <div className="obs-plot">
        {!plain && <div className="obs-scale" aria-hidden="true">{Array.from({ length: top / step + 1 }, (_, i) => <span key={i} style={{ bottom: `${(100 * i * step) / top}%` }}>{i * step}h</span>)}</div>}
        <ol style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
          {days.map((d) => (
            <li key={d.name} data-tone={d.tone ?? "cyan"}>
              <div aria-hidden="true">
                {!d.future && <i style={{ height: at(d.ms) }} />}
                {!d.future && <b style={{ bottom: at(d.ms) }}>{d.unlogged ? "–" : inHours(d.ms)}</b>}
                {!!d.target && <em style={{ bottom: at(d.target) }} data-under={d.ms - d.target >= FIGURE_SHARE * top * HOUR || undefined}><s>{inHours(d.target)}</s></em>}
              </div>
              <span aria-hidden="true">{d.name}</span>
              <span className="sr-only">{d.name}: {d.future ? "still to come" : d.unlogged ? "not logged" : hours(d.ms)}{d.target ? `, ${hours(d.target)} planned` : ""}</span>
            </li>
          ))}
        </ol>
      </div>
    </figure>
  );
}

/** Scores in order, evenly spaced, with the scale cut to the range in use. */
export function AreaLine({ label, points }: { label: string; points: { key: string; x: string; y: number; title: string }[] }) {
  const low = Math.max(0, Math.floor((Math.min(...points.map((p) => p.y)) - 5) / 10) * 10);
  const high = Math.min(100, Math.ceil((Math.max(...points.map((p) => p.y)) + 5) / 10) * 10);
  const step = high - low > 50 ? 20 : 10;
  const y = (v: number) => 100 - (100 * (v - low)) / (high - low);
  const x = (i: number) => (100 * (i + 0.5)) / points.length;
  const line = points.map((p, i) => `${x(i)},${y(p.y)}`).join(" ");
  const ticks: number[] = [];
  for (let v = low; v <= high; v += step) ticks.push(v);
  return (
    <figure className="obs-line" aria-label={label}>
      <div className="obs-scale" aria-hidden="true">{ticks.map((v) => <span key={v} style={{ bottom: `${100 - y(v)}%` }}>{v}%</span>)}</div>
      <ol style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polygon points={`${x(0)},100 ${line} ${x(points.length - 1)},100`} />
          <polyline points={line} vectorEffect="non-scaling-stroke" />
        </svg>
        {points.map((p, i) => (
          <li key={p.key} title={p.title} data-last={i === points.length - 1 || undefined}>
            <div><b style={{ bottom: `${100 - y(p.y)}%` }}>{p.y}%</b></div><span>{p.x}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Minutes in each two-hour window of each day. */
export function Heatmap({ rows }: { rows: { start: number; days: number[] }[] }) {
  const mins = (ms: number) => Math.round(ms / 60_000);
  const most = Math.max(30, ...rows.flatMap((r) => r.days.map(mins)));
  const level = (m: number) => (m <= 0 ? 0 : Math.max(1, Math.ceil((5 * m) / most)));
  return (
    <>
      <table className="obs-heat">
        <thead><tr><td />{DAYS.map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.start}><th scope="row">{showClock(r.start)}</th>{r.days.map((ms, i) => <td key={i}><i data-level={level(mins(ms))}>{mins(ms) || <span className="sr-only">0</span>}</i></td>)}</tr>
          ))}
        </tbody>
      </table>
      <div className="obs-heat-key" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((l) => <i key={l} data-level={l} />)}<span className="mono">0 – {most} min</span></div>
    </>
  );
}
