import { useLayoutEffect, useRef, useState } from "react";
import "./ModuleTransition.css";
import { reducedMotion } from "../motion";
import { motion, watchFrames } from "./motionBudget";
import { Icon, type IconName } from "./Icon";

export function ModuleTransition({name,icon}:{name:string;icon?:IconName | undefined}){
  const previous=useRef(name);
  const arriving=useRef<ReturnType<typeof setTimeout>>(undefined);
  const [shown,setShown]=useState("");
  useLayoutEffect(()=>{
    delete document.documentElement.dataset.switching;
    if(previous.current===name) return;
    previous.current=name;
    if(location.hash.startsWith("#/nexus")) { setShown(""); return; }
    setShown(name);
    // The new screen's entrance waits for the doors (--gate in machine.css).
    const root=document.documentElement;
    root.dataset.arriving="true";
    clearTimeout(arriving.current);
    // Longer than the last entrance: dropping the delay sooner makes running ones jump.
    arriving.current=setTimeout(()=>{delete root.dataset.arriving;},1700);
    const unwatch=reducedMotion() ? undefined : watchFrames();
    // The reduced-motion stylesheet hides the nameplate. Only fade the destination.
    const fade = reducedMotion() && !document.hidden
      ? document.querySelector("main.shell")?.animate(
          [{opacity:0.7}, {opacity:1}], {duration:motion.quick, easing:motion.easing})
      : undefined;
    // A busy destination can delay first paint. Let the actual fade finish
    // before removing its surface. Keep a guard for cancelled/disabled CSS.
    const timer=setTimeout(()=>setShown(""),reducedMotion() || document.hidden
      ? motion.quick * 3 : motion.enter * 5);
    return ()=>{
      fade?.cancel();
      unwatch?.();
      clearTimeout(timer);
    };
  },[name]);
  return shown ? <div key={shown} aria-hidden="true" className="module-transition"
    onAnimationEnd={event=>{
      if(event.target===event.currentTarget && event.animationName==="module-hold")setShown("");
    }}>
    <i className="module-door"/><i className="module-door"/>
    <svg className="module-reticle" viewBox="0 0 360 360" fill="none" stroke="currentColor">
      <circle cx="180" cy="180" r="167" strokeDasharray="1 5" strokeWidth="5" opacity=".55"/>
      <circle cx="180" cy="180" r="156" strokeOpacity=".35"/>
      <circle cx="180" cy="180" r="150" pathLength="360" strokeDasharray="32 3 4 51" strokeWidth="2"/>
      <g>
        <circle cx="180" cy="180" r="130" pathLength="360" strokeDasharray="18 72" stroke="var(--xp)" strokeWidth="3"/>
        <circle cx="180" cy="180" r="123" pathLength="360" strokeDasharray="72 18" strokeOpacity=".5"/>
      </g>
    </svg>
    <div className="module-lock">
      {icon && <Icon name={icon}/>}
      <span>{shown}</span>
    </div>
  </div> : null;
}
