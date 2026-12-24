import { useLayoutEffect, useRef, useState } from "react";
import "./ModuleTransition.css";
import { Icon, type IconName } from "./Icon";
import { reducedMotion } from "../motion";
import { motion, watchFrames } from "./motionBudget";

/** A short, non-interactive identification cue for module changes only. */
export function ModuleTransition({ name, icon }: { name: string; icon: IconName }) {
  const [shown, setShown] = useState("");
  const previous = useRef(name);
  useLayoutEffect(() => {
    if (previous.current === name) return;
    previous.current = name;
    if (location.hash.startsWith("#/nexus") || reducedMotion()) {
      setShown("");
      return;
    }
    setShown(name);
    const root = document.documentElement;
    root.dataset.arriving = "true";
    const clear = () => { delete root.dataset.arriving; };
    const timer = setTimeout(() => { clear(); setShown(""); }, 2 * motion.enter + motion.quick);
    const stop = watchFrames();
    return () => {
      stop();
      clearTimeout(timer);
      clear();
    };
  }, [name]);
  return <><i className="module-black" aria-hidden="true"/>{shown === name ? <div key={name} aria-hidden="true" className="module-transition">
    <div className="module-door"/>
    <div className="module-door"/>
    <svg className="module-reticle" viewBox="0 0 360 360" fill="none" stroke="currentColor">
      <circle cx="180" cy="180" r="167" strokeDasharray="1 5" strokeWidth="5" opacity=".55"/>
      <circle cx="180" cy="180" r="156" strokeOpacity=".35"/>
      <circle cx="180" cy="180" r="150" pathLength="360" strokeDasharray="32 3 4 51" strokeWidth="2"/>
    </svg>
    <svg className="module-reticle module-counter" viewBox="0 0 360 360" fill="none" stroke="currentColor">
      <circle cx="180" cy="180" r="130" pathLength="360" strokeDasharray="18 72" stroke="var(--xp)" strokeWidth="3"/>
      <circle cx="180" cy="180" r="123" pathLength="360" strokeDasharray="72 18" strokeOpacity=".5"/>
    </svg>
    <div className="module-lock">
      <Icon name={icon}/>
      <span>{shown}</span>
    </div>
  </div> : null}</>;
}
