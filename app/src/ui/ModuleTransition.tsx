import { useLayoutEffect, useRef, useState } from "react";
import "./ModuleTransition.css";

export function ModuleTransition({name}:{name:string}){
  const previous=useRef(name);
  const [shown,setShown]=useState("");
  useLayoutEffect(()=>{
    if(previous.current===name) return;
    previous.current=name;
    if(location.hash.startsWith("#/nexus")) { setShown(""); return; }
    setShown(name);
    const timer=setTimeout(()=>setShown(""),760);
    return ()=>clearTimeout(timer);
  },[name]);
  return shown ? <div key={shown} aria-hidden="true" className="module-transition"><span>{shown}</span></div> : null;
}
