/**
 * Athena's own artwork (D-080): a cover drawn for every book and article, and
 * the star map of the library. Both are worked out from the ID and stay the
 * same for good. They are still pictures, so they cost nothing once drawn.
 */
import { useState, type ReactNode } from "react";
import { seedOf, siteOf, starMap, type Entry, type EntryType, type Source } from "../../../shared/src/athena";
import { entryHref, hrefs } from "./Athena";

/** 0 to 1, different for each `n`, always the same for one seed. */
const roll = (seed: number, n: number) => { const x = Math.sin(seed * 0.0137 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
const times = <T,>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));

/** Each draws on a 200 by 300 page, in the cover's own colour. */
const ART: ((s: number) => ReactNode)[] = [
  // Orbits
  (s) => { const y = 150 + roll(s, 1) * 50; return <>{times(8, (i) => <circle key={i} cx="100" cy={y} r={14 + i * 17} opacity={0.95 - i * 0.1} strokeWidth={i % 3 === 0 ? 2.4 : 1} strokeDasharray={i % 2 ? `${20 + roll(s, i) * 90} ${8 + roll(s, i + 9) * 30}` : undefined} transform={`rotate(${roll(s, i + 20) * 360} 100 ${y})`} />)}
    <circle cx="100" cy={y} r="7" fill="currentColor" />{times(4, (i) => { const a = roll(s, i + 40) * 6.28, r = 31 + i * 34; return <circle key={i} cx={100 + Math.cos(a) * r} cy={y + Math.sin(a) * r} r={5 - i * 0.6} fill="currentColor" stroke="none" />; })}</>; },
  // A low sun over water
  (s) => { const y = 170 + roll(s, 1) * 24; return <><circle cx="100" cy={y} r="58" fill="currentColor" fillOpacity=".28" strokeWidth="2" />{times(5, (i) => <path key={i} d={`M30 ${y + 6 + i * 11}H170`} stroke="#07121f" strokeWidth={3 + i * 1.6} />)}
    {times(11, (i) => { const w = 30 + roll(s, i + 3) * 70; return <path key={i} d={`M${100 - w} ${y + 66 + i * 9}H${100 + w * roll(s, i + 30) + 10}`} opacity={0.9 - i * 0.07} />; })}</>; },
  // Ridges
  (s) => <>{times(13, (i) => { const y = 135 + i * 13; const pts = times(26, (x) => { const near = Math.exp(-(((x - 12.5) / 5) ** 2)); return `${x * 8} ${(y - near * (10 + roll(s, i * 31 + x) * 52)).toFixed(1)}`; }); return <path key={i} d={`M${pts.join("L")}`} fill="#07121f" fillOpacity=".85" opacity={0.45 + i * 0.045} strokeWidth="1.5" />; })}</>,
  // A constellation
  (s) => { const p = times(9, (i) => [24 + roll(s, i) * 152, 112 + ((i * 5) % 9) * 19 + roll(s, i + 12) * 14] as const); return <><path d={`M${p.map((q) => q.join(" ")).join("L")}`} opacity=".5" />
    {p.map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r={2.5 + roll(s, i + 50) * 4} fill="currentColor" stroke="none" /><circle cx={x} cy={y} r={9 + roll(s, i + 60) * 8} opacity=".35" /></g>)}{times(26, (i) => <circle key={`s${i}`} cx={roll(s, i + 90) * 200} cy={90 + roll(s, i + 130) * 210} r="1" fill="currentColor" stroke="none" opacity=".6" />)}</>; },
  // Prisms
  (s) => <>{times(7, (i) => { const r = 100 - i * 14, a = roll(s, 1) * 0.6 + i * (0.1 + roll(s, 2) * 0.16); const pt = (k: number) => `${(100 + Math.cos(a + k * 2.094 - 1.571) * r).toFixed(1)} ${(195 + Math.sin(a + k * 2.094 - 1.571) * r).toFixed(1)}`; return <path key={i} d={`M${pt(0)}L${pt(1)}L${pt(2)}Z`} opacity={0.35 + i * 0.1} strokeWidth={i === 6 ? 2.4 : 1.2} fill="currentColor" fillOpacity={i * 0.02} />; })}</>,
];

export function Cover({ source }: { source: Source }) {
  const seed = seedOf(source.id);
  return <span className="cover" data-tint={seed % 5} data-type={source.type} aria-hidden="true">
    <svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMax slice" fill="none" stroke="currentColor">{ART[Math.floor(seed / 5) % ART.length]!(seed)}</svg>
    <b>{source.title}</b><i>{source.author || siteOf(source.url)}</i></span>;
}

const KINDS: Record<EntryType, string> = { note: "Note", character: "Character", quote: "Quote" };

/**
 * The library as a star map: a bright star for each book, small ones round it
 * for what Dan has written, and a line between books in the same folder.
 * Everything in it can also be reached from the lists, so it is mouse-only.
 */
export function StarMap({ sources, entries }: { sources: readonly Source[]; entries: readonly Entry[] }) {
  const map = starMap(sources, entries);
  const [over, setOver] = useState("");
  const show = (text: string) => ({ onPointerEnter: () => setOver(text), onPointerLeave: () => setOver("") });
  return <figure className="star-map" aria-hidden="true">
    <svg viewBox="0 0 400 400">
      <g className="map-frame"><circle cx="200" cy="200" r="196" /><circle cx="200" cy="200" r="188" strokeDasharray="1 7.2" strokeWidth="6" /><circle cx="200" cy="200" r="128" strokeDasharray="2 8" /><circle cx="200" cy="200" r="78" /><circle cx="200" cy="200" r="38" />
        <path d="M200 4V60M200 340V396M4 200H60M340 200H396" /></g>
      <path className="map-owl" d="M182 184Q191 190 200 190Q209 190 218 184V206Q218 220 200 226Q182 220 182 206ZM191 201m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M209 201m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M200 206V211" />
      {map.lines.map((l, i) => <path key={i} className="map-line" d={`M${l.x1} ${l.y1}L${l.x2} ${l.y2}`} />)}
      {map.stars.map((s) => <g key={s.source.id}>
        {s.around.map((a) => <path key={a.entry.id} className="map-tie" d={`M${s.x} ${s.y}L${a.x} ${a.y}`} />)}
        {s.around.map((a) => <Dot key={a.entry.id} {...a} name={`${KINDS[a.entry.type]} · ${s.source.title}`} />)}
        <a className="map-book" href={hrefs.book(s.source.id)} tabIndex={-1} data-tint={seedOf(s.source.id) % 5} data-done={s.source.done || undefined} {...show(s.source.title)}>
          <circle className="hit" cx={s.x} cy={s.y} r="16" /><circle className="halo" cx={s.x} cy={s.y} r={s.r + 5} /><circle className="core" cx={s.x} cy={s.y} r={s.r} /></a>
      </g>)}
      {map.loose.map((a) => <Dot key={a.entry.id} {...a} name={KINDS[a.entry.type]} />)}
    </svg>
    <figcaption>{over || (sources.length ? `${sources.length} ${sources.length === 1 ? "title" : "titles"} · ${entries.length} written` : "Every book you add becomes a star")}</figcaption>
  </figure>;

  function Dot({ entry, x, y, name }: { entry: Entry; x: number; y: number; name: string }) {
    return <a className="map-dot" data-type={entry.type} href={entryHref(entry)} tabIndex={-1} {...show(`${name}${entry.title ? ` · ${entry.title}` : ""}`)}><circle className="hit" cx={x} cy={y} r="7" /><circle cx={x} cy={y} r="2.6" /></a>;
  }
}
