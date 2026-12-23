/** The radar scope: football's and athletics' stats, and the areas of a talk. */
import "./RadarScope.css";

/** `score` is 0 to 100, or null for an axis with nothing to draw. `text` is what is written under its name, and `tone` marks it for a page's own colours. */
export interface ScopeAxis<K extends string> { key: K; label: string; score: number | null; text: string; tone?: string }

const EDGE = 125;
function point(i: number, radius: number, n: number) {
  const angle = 2 * Math.PI * i / n;
  return { x: radius * Math.sin(angle), y: -radius * Math.cos(angle) };
}
function Trace({ scores, past }: { scores: readonly (number | null)[]; past: boolean }) {
  const n = scores.length;
  const points = scores.map((s,i) => s === null ? null : point(i, s / 100 * EDGE, n));
  return <g className={past?"":"ath-current"} stroke={past ? "var(--violet)" : "var(--accent)"} opacity={past ? .55 : 1}
    strokeWidth="2.5" strokeDasharray={past ? "5 4" : undefined}>
    {points.map((p,i) => {
      if (!p) return null;
      const next = points[(i+1)%n];
      return <g key={i}>
        {next && <path d={`M0 0L${p.x} ${p.y}L${next.x} ${next.y}Z`} fill={past ? "#af9bff14" : "#51deff40"} stroke="none" />}
        {next && <line x1={p.x} y1={p.y} x2={next.x} y2={next.y} />}
        <circle cx={p.x} cy={p.y} r={past ? 6 : 4} fill="var(--bg)" />
      </g>;
    })}
  </g>;
}

export function RadarScope<K extends string>({ axes, past, rings = 5, selected, onSelect }: {
  axes: readonly ScopeAxis<K>[]; past?: readonly (number | null)[] | null; rings?: number; selected: K | undefined; onSelect: (key: K) => void;
}) {
  const n = axes.length;
  return <div className="ath-scope" data-axes={n}>
    <svg viewBox="-200 -176 400 352" aria-hidden="true" fill="none" stroke="#32748e">
      <defs>
        <radialGradient id="scope-depth">
          <stop stopColor="#225487" stopOpacity=".65"/>
          <stop offset=".83" stopColor="#0a223b" stopOpacity=".4"/>
          <stop offset="1" stopColor="#27dcff" stopOpacity=".13"/>
        </radialGradient>
      </defs>
      <circle r="138" fill="url(#scope-depth)" stroke="#30607c"/>
      <circle r="160" strokeOpacity=".5"/>
      {[0,90,180,270].map(angle=><g key={angle} transform={"rotate("+angle+")"}>
        <path d="M-4 -163H4L0 -155Z" fill="#87f2ff" stroke="none"/>
        <path d="M-25 -131H-8M8 -131H25" stroke="#4db9dd"/>
      </g>)}
      <circle r="144" strokeOpacity=".5" />
      {Array.from({length:rings},(_,i)=>EDGE*(i+1)/rings).map(r => <polygon key={r} strokeDasharray="2 3" points={axes.map((_,i) => {
        const p = point(i,r,n); return p.x + "," + p.y;
      }).join(" ")} />)}
      {axes.map((a,i) => { const p = point(i,EDGE,n);
        return <line key={a.key} x2={p.x} y2={p.y} strokeDasharray="2 3" stroke={a.key===selected?"var(--accent)":"#486588"} />;
      })}
      <circle r="3" fill="#acfbff" stroke="none"/>
      {past && <Trace scores={past} past />}<Trace scores={axes.map(a=>a.score)} past={false} />
    </svg>
    <div className="ath-rotations" aria-hidden="true">
    <svg className="ath-layer ath-scan" viewBox="-176 -176 352 352" aria-hidden="true" fill="none" stroke="#32748e">
      <g stroke="var(--accent)">
        {Array.from({length:20},(_,i)=><path key={i} transform={"rotate("+(-2*i)+")"} d="M0 0L-4.4 -124H0Z" fill="currentColor" fillOpacity={.21*(1-i/20)} stroke="none"/>)}
        <path d="M0 0V-138" opacity=".8"/>
        <path d="M-32 -140A144 144 0 0 1 0 -144" strokeWidth="2"/>
        <circle cy="-144" r="2.5" fill="currentColor"/>
      </g>
    </svg>
    <svg className="ath-layer ath-ticks" viewBox="-176 -176 352 352" aria-hidden="true" fill="none" stroke="#32748e">
      <circle r="156" strokeDasharray="1 6" strokeWidth="6" stroke="#4696ae" />
    </svg>
    <svg className="ath-layer ath-rim" viewBox="-176 -176 352 352" aria-hidden="true" fill="none" stroke="#32748e">
      <circle r="165" pathLength="360" strokeDasharray="18 2 3 2 3 62" strokeWidth="3" stroke="#49daff"/>
    </svg>
    <svg className="ath-layer ath-orbit" viewBox="-176 -176 352 352" aria-hidden="true" fill="none" stroke="#32748e">
      <circle r="149" pathLength="100" strokeDasharray="6 1 1 2" strokeWidth="2" />
    </svg>
    </div>
    {axes.map((a,i) => {
      const p = point(i,149,n);
      return <button type="button" className="ath-axis" data-tone={a.tone} key={a.key} aria-pressed={a.key===selected} onClick={()=>onSelect(a.key)}
        style={{ left: (50+p.x/4)+"%", top: (50+p.y/3.52)+"%" }}>
        {a.label}<b>{a.text}</b></button>;
    })}
  </div>;
}
