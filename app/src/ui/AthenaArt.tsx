/**
 * Athena's own artwork (D-080): a cover drawn for every book and article, and
 * the star map of the library. Both are worked out from the ID and stay the
 * same for good, and rest once drawn, so they cost nothing on a still screen.
 */
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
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

/** Two spiral arms of fine dust: many round dots in one path, so a layer of it is cheap to draw and turn. */
const dust = (seed: number, count: number, spread: number) => times(count, (i) => {
  const far = Math.sqrt(roll(seed, i)), r = 30 + far * 150;
  const a = far * 4.4 + (i % 2) * Math.PI + (roll(seed, i + 500) - 0.5) * spread * (1.25 - far * 0.6);
  return `M${(200 + Math.cos(a) * r).toFixed(1)} ${(200 + Math.sin(a) * r).toFixed(1)}h0`;
}).join("");
const DUST = [dust(11, 620, 1.2), dust(47, 260, 0.7), dust(83, 70, 0.8)];
/** The glow the dust sits in: the same two arms as lines, drawn wide and faint. */
const ARMS = [0, Math.PI].map((turn) => `M${times(40, (i) => { const far = 0.12 + (i / 39) * 0.9, r = 30 + far * 150, a = far * 4.4 + turn; return `${(200 + Math.cos(a) * r).toFixed(1)} ${(200 + Math.sin(a) * r).toFixed(1)}`; }).join("L")}`).join("");

/** A four-pointed glint. */
const glint = (x: number, y: number, r: number) => `M${x - r} ${y}Q${x} ${y} ${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Z`;

/** The stretch of orbit a star has just travelled, `turn` radians long. */
function trailOf(x: number, y: number, turn: number) {
  const r = Math.hypot(x - 200, y - 200), a = Math.atan2(y - 200, x - 200) - turn;
  return `M${(200 + Math.cos(a) * r).toFixed(1)} ${(200 + Math.sin(a) * r).toFixed(1)}A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${x} ${y}`;
}

/** What the map has shown since the app opened, so only something added after that flies in. */
let seen: Set<string> | null = null;

/**
 * The library as a small galaxy: a bright star for each book, small ones round
 * it for what Dan has written, and a line between books in the same folder.
 * It sweeps into place on opening and then rests (D-071): each layer is one
 * element that turns as a whole, and the dust only drifts under a mouse.
 * Everything in it can also be reached from the lists, so it is mouse-only.
 */
export function StarMap({ sources, entries }: { sources: readonly Source[]; entries: readonly Entry[] }) {
  const map = starMap(sources, entries);
  const [over, setOver] = useState("");
  const [run, setRun] = useState(0);
  const show = (text: string) => ({ onPointerEnter: () => setOver(text), onPointerLeave: () => setOver("") });

  const ids = [...sources, ...entries].map((x) => x.id);
  // Something new waits for the opening sweep if the map has only just appeared.
  const born = useRef(new Map<string, string>()), settled = useRef(false);
  const fresh = seen ? ids.filter((id) => !seen!.has(id) && !born.current.has(id)) : [];
  // A whole library arriving from another device is not a run of new stars.
  if (fresh.length <= 4) fresh.forEach((id) => born.current.set(id, settled.current ? "150ms" : "1500ms"));
  useEffect(() => { seen = new Set(ids); settled.current = true; });
  const arrival = (id: string) => born.current.has(id) ? { "data-new": true, style: { "--fly": born.current.get(id) } as CSSProperties } : {};

  // The layers lean towards the mouse by different amounts, which gives the map depth.
  const lean = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse") return;
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--lean-x", ((e.clientX - box.left) / box.width - 0.5).toFixed(3));
    e.currentTarget.style.setProperty("--lean-y", ((e.clientY - box.top) / box.height - 0.5).toFixed(3));
  };
  const level = (e: PointerEvent<HTMLElement>) => { e.currentTarget.style.removeProperty("--lean-x"); e.currentTarget.style.removeProperty("--lean-y"); };

  const dot = ({ entry, x, y }: { entry: Entry; x: number; y: number }, name: string) =>
    <a key={entry.id} className="map-dot" data-type={entry.type} href={entryHref(entry)} tabIndex={-1} {...arrival(entry.id)} {...show(`${name}${entry.title ? ` · ${entry.title}` : ""}`)}>
      <circle className="hit" cx={x} cy={y} r="7" /><circle className="glow" cx={x} cy={y} r="5.5" /><circle className="core" cx={x} cy={y} r="2.4" /></a>;

  return <figure className="star-map" aria-hidden="true" onPointerMove={lean} onPointerLeave={level}>
    <div className="map-sky" key={run}>
      <div className="map-layer map-dust"><svg viewBox="0 0 400 400"><g>{DUST.map((d, i) => <path key={i} d={d} />)}</g><defs><radialGradient id="map-arm" gradientUnits="userSpaceOnUse" cx="200" cy="200" r="176"><stop offset=".2" stopOpacity=".5" /><stop offset=".55" /><stop offset="1" stopOpacity="0" /></radialGradient></defs>{[76, 67, 58, 49, 40, 31, 22, 13].map((w) => <path key={w} className="arm" d={ARMS} strokeWidth={w} />)}</svg></div>
      <svg className="map-layer map-frame" viewBox="0 0 400 400"><circle cx="200" cy="200" r="196" /><circle cx="200" cy="200" r="188" strokeDasharray="1 7.2" strokeWidth="6" />
        <path d="M200 4V26M200 374V396M4 200H26M374 200H396" /><path className="map-arc" d={`${trailOf(200, 4, 0.9)}${trailOf(200, 396, 0.9)}`} /></svg>
      <svg className="map-layer map-stars" viewBox="0 0 400 400">
        <defs>{times(5, (i) => <radialGradient key={i} id={`map-glow-${i}`} data-tint={i}><stop offset="0" stopOpacity=".75" /><stop offset=".35" stopOpacity=".22" /><stop offset="1" stopOpacity="0" /></radialGradient>)}</defs>
        {map.places.map((p, i) => <g key={i} className="map-place"><path d={trailOf(p.x, p.y, 0.7)} /><circle cx={p.x} cy={p.y} r="5" /></g>)}
        {map.lines.map((l, i) => <path key={i} className="map-line" d={`M${l.x1} ${l.y1}L${l.x2} ${l.y2}`} />)}
        {map.stars.map((s) => { const tint = seedOf(s.source.id) % 5; return <g key={s.source.id} className="map-system" data-tint={tint}>
          <path className="map-trail" d={trailOf(s.x, s.y, 1.1)} /><path className="map-trail near" d={trailOf(s.x, s.y, 0.45)} />
          {s.around.map((a) => <path key={a.entry.id} className="map-tie" d={`M${s.x} ${s.y}L${a.x} ${a.y}`} />)}
          <a className="map-book" href={hrefs.book(s.source.id)} tabIndex={-1} data-done={s.source.done || undefined} {...arrival(s.source.id)} {...show(s.source.title)}>
            <circle className="hit" cx={s.x} cy={s.y} r="16" />
            {born.current.has(s.source.id) && <circle className="ripple" cx={s.x} cy={s.y} r="30" />}
            <circle className="halo" cx={s.x} cy={s.y} r={s.r * 3.4} fill={`url(#map-glow-${tint})`} /><path className="glint" d={glint(s.x, s.y, s.r * 2.7)} /><circle className="core" cx={s.x} cy={s.y} r={s.r * 0.8} />
            <circle className="reticle" cx={s.x} cy={s.y} r={s.r + 10} pathLength="8" /></a>
          {s.around.map((a) => dot(a, `${KINDS[a.entry.type]} · ${s.source.title}`))}
        </g>; })}
        {map.loose.map((a) => dot(a, KINDS[a.entry.type]))}
      </svg>
      <svg className="map-layer map-heart" viewBox="0 0 400 400"><defs><radialGradient id="map-heart"><stop offset="0" stopOpacity=".55" /><stop offset=".5" stopOpacity=".16" /><stop offset="1" stopOpacity="0" /></radialGradient></defs>
        <g onClick={() => setRun(run + 1)}><circle cx="200" cy="200" r="62" fill="url(#map-heart)" /><circle className="map-disc" cx="200" cy="200" r="33" />
          <path className="map-owl" d="M182 184Q191 190 200 190Q209 190 218 184V206Q218 220 200 226Q182 220 182 206ZM191 201m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M209 201m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M200 206V211" /></g></svg>
    </div>
    <figcaption>{over || (sources.length ? `${sources.length} ${sources.length === 1 ? "title" : "titles"} · ${entries.length} written` : "Your star map")}<small>{sources.length ? "Stars are books, dots are what you wrote" : "Every book you add becomes a star"}</small></figcaption>
  </figure>;
}
