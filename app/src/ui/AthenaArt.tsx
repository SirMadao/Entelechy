/**
 * Athena's own artwork (D-080): a cover drawn for every book and article, and
 * the star map of the library. Both are worked out from the ID and stay the
 * same for good, and rest once drawn, so they cost nothing on a still screen.
 */
import { memo, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { seedOf, siteOf, starMap, type Entry, type EntryType, type Source } from "../../../shared/src/athena";
import { reducedMotion } from "../motion";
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
 * The lists also link to every title and entry. The owl replays the sweep.
 */
type MapProps = { sources: readonly Source[]; entries: readonly Entry[] };

export function StarMap({ sources, entries }: MapProps) {
  const [over, setOver] = useState("");
  return <figure className="star-map">
    <StarField sources={sources} entries={entries} setOver={setOver} />
    <figcaption>{over || (sources.length ? `${sources.length} ${sources.length === 1 ? "title" : "titles"} · ${entries.length} written` : "Your star map")}<small>{sources.length ? "Stars are books, dots are what you wrote" : "Every book you add becomes a star"}</small><span className="map-hint">Select the owl to replay</span></figcaption>
  </figure>;
}

// Hovering a title only changes the caption. Keep the SVG and its layout intact.
const StarField = memo(function StarField({ sources, entries, setOver }: MapProps & { setOver: (text: string) => void }) {
  const map = starMap(sources, entries);
  const [run, setRun] = useState(0);
  const show = (text: string) => ({ onPointerEnter: () => setOver(text), onPointerLeave: () => setOver("") });

  const ids = [...sources, ...entries].map((x) => x.id);
  const born = useRef(new Set<string>());
  const fresh = seen ? ids.filter((id) => !seen!.has(id) && !born.current.has(id)) : [];
  // A whole library arriving from another device is not a run of new stars.
  if (fresh.length <= 4) fresh.forEach((id) => born.current.add(id));
  useEffect(() => { seen = new Set(ids); });
  const arrival = (id: string) => born.current.has(id) ? { "data-new": true } : {};

  // Batch pointer events into one read per frame. Write only to the three
  // moving layers so inherited properties never invalidate the entire galaxy.
  const dustLayer = useRef<HTMLDivElement>(null);
  const stars = useRef<SVGSVGElement>(null);
  const heart = useRef<SVGSVGElement>(null);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const lean = ({ pointerType, currentTarget, clientX, clientY }: PointerEvent<HTMLElement>) => {
    if (pointerType !== "mouse" || reducedMotion() || document.documentElement.hasAttribute("data-lite")) return;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const box = currentTarget.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const x = (clientX - box.left) / box.width - 0.5;
      const y = (clientY - box.top) / box.height - 0.5;
      const shift = (depth: number) => `translate(${x * depth}px, ${y * depth}px)`;
      if (dustLayer.current) dustLayer.current.style.transform = shift(-6);
      if (stars.current) stars.current.style.transform = shift(6);
      if (heart.current) heart.current.style.transform = shift(10);
    });
  };
  const level = () => {
    cancelAnimationFrame(frame.current);
    for (const layer of [dustLayer, stars, heart]) layer.current?.style.removeProperty("transform");
  };

  const dot = ({ entry, x, y }: { entry: Entry; x: number; y: number }, name: string) =>
    <a key={entry.id} className="map-dot" data-type={entry.type} href={entryHref(entry)} tabIndex={-1} {...arrival(entry.id)} {...show(`${name}${entry.title ? ` · ${entry.title}` : ""}`)}>
      <circle className="hit" cx={x} cy={y} r="7" /><circle className="glow" cx={x} cy={y} r="5.5" /><circle className="core" cx={x} cy={y} r="2.4" /></a>;

  return <div className="map-sky" onPointerMove={lean} onPointerLeave={level} onPointerCancel={level}>
      <button type="button" className="map-replay" aria-label="Replay star map animation" title="Replay star map animation" onClick={() => setRun(run + 1)} />
      <div key={run} aria-hidden="true">
      <div ref={dustLayer} className="map-layer map-dust"><svg viewBox="0 0 400 400"><g>{DUST.map((d, i) => <path key={i} d={d} />)}</g><defs><radialGradient id="map-arm" gradientUnits="userSpaceOnUse" cx="200" cy="200" r="176"><stop offset=".2" stopOpacity=".5" /><stop offset=".55" /><stop offset="1" stopOpacity="0" /></radialGradient></defs>{[76, 67, 58, 49, 40, 31, 22, 13].map((w) => <path key={w} className="arm" d={ARMS} strokeWidth={w} />)}</svg></div>
      <svg className="map-layer map-frame" viewBox="0 0 400 400">
        <circle cx="200" cy="200" r="196" />
        <circle cx="200" cy="200" r="188" pathLength="180" strokeDasharray=".3 .7" strokeWidth="6" />
        <circle className="map-arc" cx="200" cy="200" r="196" pathLength="360" strokeDasharray="32 3 4 51" />
        <circle cx="200" cy="200" r="178" pathLength="360" strokeDasharray="78 12" />
        <circle cx="200" cy="200" r="124" strokeDasharray="1 5" />
        {times(4, i => <path key={i} className="map-bearing" transform={`rotate(${90 * i} 200 200)`} d="M194 8L200 19L206 8Z M200 23V33" />)}
        <path className="map-orbit" d="M44 109C-13 211 337 392 365 280C392 179 95 20 44 109Z" />
      </svg>
      <div className="map-layer map-sweep" />
      <svg ref={stars} className="map-layer map-stars" viewBox="0 0 400 400">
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
      <svg ref={heart} className="map-layer map-heart" viewBox="0 0 400 400"><defs><radialGradient id="map-heart"><stop offset="0" stopOpacity=".55" /><stop offset=".5" stopOpacity=".16" /><stop offset="1" stopOpacity="0" /></radialGradient></defs>
        <circle cx="200" cy="200" r="72" fill="url(#map-heart)" />
        <circle className="map-disc" cx="200" cy="200" r="35" />
        <circle className="map-crown" cx="200" cy="200" r="41" pathLength="360" strokeDasharray="48 5 4 33" />
        <g className="map-owl">
          <path d="M178 181L200 189L222 181L218 208L209 219L200 224L191 219L182 208Z M178 181L194 193L200 201L206 193L222 181 M188 210L200 219L212 210" />
          <circle cx="190" cy="200" r="6.5" /><circle cx="210" cy="200" r="6.5" />
          <path className="map-bearing" d="M197 205L200 211L203 205Z M188 200L190 198L192 200L190 202Z M208 200L210 198L212 200L210 202Z" />
        </g>
      </svg>
      </div>
    </div>;
});
