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

/** A point on a spiral that opens anticlockwise, so its arms trail as it turns clockwise. */
const spiralPoint = (inner: number, outer: number, start: number, t: number, spread = 0) => {
  const r = inner * (outer / inner) ** t;
  const angle = start - 5.2 * t + spread / r;
  return `${(100 + r * Math.sin(angle)).toFixed(2)} ${(100 - r * Math.cos(angle)).toFixed(2)}`;
};
const SPIRAL_STEPS = Array.from({length: 49}, (_, i) => i / 48);

/** A tapered arm: thin at the core, widest part way out, thin again at the tip. */
function spiralArm(start: number) {
  const half = (t: number) => 4.4 * Math.sin(Math.PI * t ** .6) * (.35 + .65 * t);
  const edge = (side: number) => SPIRAL_STEPS.map(t => spiralPoint(6, 55, start, t, side * half(t)));
  return `M${[...edge(-1), ...edge(1).reverse()].join("L")}Z`;
}
const spiralTrail = (start: number, inner: number, outer: number) =>
  `M${SPIRAL_STEPS.map(t => spiralPoint(inner, outer, start, t)).join("L")}`;

const VORTEX = [0, 1, 2].map(i => {
  const start = i * 2 * Math.PI / 3;
  return {arm: spiralArm(start), near: spiralTrail(start - .42, 8, 54), far: spiralTrail(start - .8, 10, 52)};
});

/** The glowing core and the three-armed spiral that turns around it, drawn as one layer. */
export function Vortex() {
  const id = useId();
  return <InstrumentLayer motion="vortex">
    <defs>
      <radialGradient id={`${id}core`}>
        <stop stopColor="var(--accent-bright)" />
        <stop offset=".09" stopColor="var(--accent)" />
        <stop offset=".22" stopColor="var(--accent)" stopOpacity=".35" />
        <stop offset=".85" stopColor="var(--accent)" stopOpacity=".04" />
        <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={`${id}arm`} gradientUnits="userSpaceOnUse" cx="100" cy="100" r="56">
        <stop stopColor="var(--accent-bright)" />
        <stop offset=".45" stopColor="var(--accent)" stopOpacity=".9" />
        <stop offset="1" stopColor="var(--accent)" stopOpacity=".2" />
      </radialGradient>
    </defs>
    <circle cx="100" cy="100" r="39" stroke="none" fill={`url(#${id}core)`} />
    {VORTEX.map(({arm, near, far}) => <g key={arm} stroke={`url(#${id}arm)`}>
      <path d={arm} stroke="none" fill={`url(#${id}arm)`} />
      <path d={near} strokeWidth="1" />
      <path d={far} strokeWidth=".7" opacity=".6" />
    </g>)}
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
