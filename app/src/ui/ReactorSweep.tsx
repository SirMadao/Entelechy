import { useId } from "react";

/** A tapered light trail in the gap between the instrument rings. */
export function ReactorSweep({centre, radius}: {centre:number; radius:number}) {
  const id = useId();
  const arc = "M-50 -86.603 A100 100 0 0 1 0 -100";
  return <g className="hud-second" fill="none">
    {centre===100 && <g transform="translate(100 100)">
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
  </g>;
}
