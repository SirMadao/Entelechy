import { useId, useState, type ReactNode } from "react";

/** Rotate a whole SVG surface so the browser can reuse the painted artwork. */
export function InstrumentLayer({children, motion="", size=200}:{
  children:ReactNode; motion?:string; size?:number
}) {
  return <svg className={`instrument-layer ${motion}`} viewBox={`0 0 ${size} ${size}`}
    aria-hidden="true" fill="none" stroke="currentColor">{children}</svg>;
}

/** A tapered light trail in the gap between the instrument rings. */
export function ReactorSweep({centre, radius}: {centre:number; radius:number}) {
  const id = useId();
  const arc = "M-50 -86.603 A100 100 0 0 1 0 -100";
  return <InstrumentLayer motion="hud-second" size={centre*2}>
    {centre===100 && <g transform="translate(100 100)" stroke="none">
      {Array.from({length:12},(_,i)=><polygon key={i} points="0,0 0,-80 5.6,-79.8" transform={`rotate(${i*4-48})`} fill="#55efff" opacity={(i+1)*.012}/>)}
    </g>}
    <defs>
      <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="-50" y1="-87" x2="0" y2="-100">
        <stop stopColor="#28bfff" stopOpacity="0" />
        <stop offset=".65" stopColor="#34dafe" stopOpacity=".55" />
        <stop offset="1" stopColor="#95faff" />
      </linearGradient>
    </defs>
    <g transform={`translate(${centre} ${centre}) scale(${radius / 100})`} stroke={`url(#${id})`} strokeLinecap="round">
      <path d={arc} strokeWidth="10" opacity=".12" />
      <path d={arc} strokeWidth="6" opacity=".28" />
      <path d={arc} strokeWidth="2.5" />
    </g>
  </InstrumentLayer>;
}

/** The glowing core and eight iris blades, like a camera's. They turn and close together. */
export function ServoIris() {
  const at = (r: number, deg: number) => `${100 + r * Math.sin(deg * Math.PI / 180)} ${100 - r * Math.cos(deg * Math.PI / 180)}`;
  return <InstrumentLayer motion="servo-iris">
    <defs>
      <radialGradient id="core">
        <stop stopColor="var(--accent-bright)" />
        <stop offset=".09" stopColor="var(--accent)" />
        <stop offset=".22" stopColor="var(--accent)" stopOpacity=".35" />
        <stop offset=".85" stopColor="var(--accent)" stopOpacity=".04" />
        <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
      </radialGradient>
    </defs>
    <circle cx="100" cy="100" r="39" stroke="none" fill="url(#core)" />
    {Array.from({length:8}, (_, i) => <path key={i} opacity=".6" strokeWidth="1.2"
      d={`M${at(54, i * 45)}L${at(29, i * 45 + 58)}L${at(33, i * 45 + 92)}`} fill="#51deff0c" />)}
  </InstrumentLayer>;
}

/** Four clamps on a ring, moved by the servo animation. */
export function ServoJaws({radius, size = 200, width = 3}: {radius:number; size?:number; width?:number}) {
  const c = size / 2;
  return <InstrumentLayer motion="servo-jaws" size={size}>
    <circle cx={c} cy={c} r={radius} pathLength="360" strokeWidth={width} strokeDasharray="26 64" strokeDashoffset="13" />
    {[0, 90, 180, 270].map(a => <path key={a} transform={`rotate(${a} ${c} ${c})`} strokeWidth={width / 2}
      d={`M${c - width * 2} ${c - radius + width * 1.6}h${width * 4}`} />)}
  </InstrumentLayer>;
}

/** Points at the current second. The offset starts it in the right place. */
export function SecondHand() {
  const [delay] = useState(() => -(Date.now() % 60_000));
  return <svg className="instrument-layer servo-hand" viewBox="0 0 200 200" aria-hidden="true" style={{animationDelay: `${delay}ms`}}>
    <path d="M100 30l4.5 -8.5h-9z" fill="currentColor" />
    <path d="M100 30v7" stroke="currentColor" strokeWidth="1.5" />
  </svg>;
}
