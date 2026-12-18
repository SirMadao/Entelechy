import { useLayoutEffect, useRef, useState } from "react";
import "./ModuleTransition.css";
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
    const timer=setTimeout(()=>setShown(""),1060);
    return ()=>clearTimeout(timer);
  },[name]);
  return shown ? <div key={shown} aria-hidden="true" className="module-transition">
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
