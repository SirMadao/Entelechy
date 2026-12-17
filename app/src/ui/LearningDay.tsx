import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { minuteOfDay, showClock } from "../../../shared/src/chronos";
import "./LearningDay.css";

const HOUR = 3_600_000;

export function LearningDay({ start, end, summary, children }: {
  start: number; end: number; summary: ReactNode; children: ReactNode;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ first: false, last: false });
  // London clock changes can give the day 23 or 25 elapsed hours.
  const hours = (end - start) / HOUR;

  function move(step: number) {
    const el = viewport.current!;
    const unit = el.scrollWidth / hours;
    el.scrollLeft = step ? el.scrollLeft + step * unit : (Math.floor((Date.now() - start) / HOUR) - 1) * unit;
  }

  useLayoutEffect(() => {
    const el = viewport.current!;
    const update = () => {
      const first = el.scrollLeft <= 1;
      const last = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
      setEdges(old => old.first === first && old.last === last ? old : { first, last });
    };
    // A physical mouse wheel pans the strip. Leave trackpad swipes, zoom
    // and outward scrolling at either edge to the browser.
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.shiftKey || e.deltaX || !e.deltaY) return;
      const before = el.scrollLeft;
      el.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientWidth : 1);
      if (el.scrollLeft !== before) e.preventDefault();
    };
    const resize = new ResizeObserver(() => { move(0); update(); });
    resize.observe(el);
    el.addEventListener("scroll", update);
    el.addEventListener("wheel", wheel, { passive: false });
    move(0);
    update();
    return () => {
      resize.disconnect();
      el.removeEventListener("scroll", update);
      el.removeEventListener("wheel", wheel);
    };
  }, [start, end]);

  return <section className="panel lday" aria-labelledby="ld-title">
    <div className="panel-head">
      <h2 id="ld-title">Learning day</h2>
      <span className="mono">{summary}</span>
      <div className="day-controls">
        <button aria-label="Earlier hour" disabled={edges.first} onClick={() => move(-1)}>‹</button>
        <button onClick={() => move(0)}>Now</button>
        <button aria-label="Later hour" disabled={edges.last} onClick={() => move(1)}>›</button>
      </div>
    </div>
    <div ref={viewport} className="day-viewport" tabIndex={0} role="region" aria-label="Scroll through today’s hours"
      onKeyDown={e => {
        if (e.key === "Home" || e.key === "End") {
          e.preventDefault();
          e.currentTarget.scrollLeft = e.key === "Home" ? 0 : e.currentTarget.scrollWidth;
        } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          move(e.key === "ArrowLeft" ? -1 : 1);
        }
      }}>
      <div className="day-strip" style={{ "--day-hours": hours } as React.CSSProperties}>
        {children}
        <div className="hours">{Array.from({ length: hours + 1 }, (_, i) =>
          <time key={i} style={{ left: (100 * i / hours) + "%" }}>
            {i === hours ? "24:00" : showClock(minuteOfDay(start + i * HOUR))}
          </time>)}</div>
      </div>
    </div>
    <div className="lane-key">
      <span>Plan</span><span>Google Calendar</span><span>Focus</span>
      <a className="button od-chronos" href="#/chronos">Open Chronos →</a>
    </div>
  </section>;
}
