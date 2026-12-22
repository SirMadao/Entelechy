import { useLayoutEffect, useRef, useState } from "react";
import "./ModuleTransition.css";
import { reducedMotion } from "../motion";
import { motion } from "./motionBudget";
import { Icon, type IconName } from "./Icon";

export function ModuleTransition({name,icon}:{name:string;icon?:IconName | undefined}){
  const previous=useRef(name);
  const [shown,setShown]=useState("");
  useLayoutEffect(()=>{
    delete document.documentElement.dataset.switching;
    if(previous.current===name) return;
    previous.current=name;
    if(location.hash.startsWith("#/nexus")) { setShown(""); return; }
    setShown(name);
    // The reduced-motion stylesheet hides the nameplate. Only fade the destination.
    const fade = reducedMotion() && !document.hidden
      ? document.querySelector("main.shell")?.animate(
          [{opacity:0.7}, {opacity:1}], {duration:motion.quick, easing:motion.easing})
      : undefined;
    // A busy destination can delay first paint. Let the actual fade finish
    // before removing its surface. Keep a guard for cancelled/disabled CSS.
    const timer=setTimeout(()=>setShown(""),reducedMotion() || document.hidden
      ? motion.quick * 3 : motion.enter * 5);
    // The new screen's panels wait for the gate to part (see deck.css).
    const root=document.documentElement;
    root.dataset.arriving="";
    const arrived=setTimeout(()=>{delete root.dataset.arriving;},900);
    return ()=>{
      clearTimeout(arrived);
      delete root.dataset.arriving;
      fade?.cancel();
      clearTimeout(timer);
    };
  },[name]);
  return shown ? <div key={shown} aria-hidden="true" className="module-transition"
    onAnimationEnd={event=>{
      if(event.target===event.currentTarget && event.animationName==="module-gate")setShown("");
    }}>
    <i className="gate-top"/><i className="gate-bottom"/><i className="gate-seam"/>
    <div className="module-lock">
      {icon && <Icon name={icon}/>}
      <span>{shown}</span>
    </div>
  </div> : null;
}
