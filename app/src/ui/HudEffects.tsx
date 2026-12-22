import { monitorMotion } from "./motionBudget";
import { useEffect, useRef, type CSSProperties } from "react";
import "./HudEffects.css";
import { reducedMotion } from "../motion";

const reduced = reducedMotion;

// Keep the final value in the document for assistive technology. Only the
// visual copy changes, without dispatching React renders on every frame.
export function Count({value}:{value:number}) {
  const ref=useRef<HTMLSpanElement>(null);
  const last=useRef(0);
  useEffect(()=>{
    const el=ref.current!;
    const start=last.current;
    last.current=value;
    if(reduced() || value<=start)return;
    let frame=0;
    const began=performance.now();
    const draw=(at:number)=>{
      const t=Math.max(0,Math.min(1,(at-began)/900));
      if(t===1 || reduced() || document.hidden || el.closest("[data-sleep]")){el.removeAttribute("data-count");return;}
      el.dataset.count=Math.round(value-(value-start)*(1-t)**3).toLocaleString("en-GB");
      frame=requestAnimationFrame(draw);
    };
    draw(began);
    return ()=>{cancelAnimationFrame(frame);el.removeAttribute("data-count");};
  },[value]);
  return <span className="hud-number" ref={ref}><span>{value.toLocaleString("en-GB")}</span></span>;
}

/** Grid lines the background's light packets run along: down, across, down... */
const PACKETS=[7,4,16,9,24,14];

export function Atmosphere(){
  useEffect(monitorMotion, []);
  useEffect(()=>{
    function hit(e:MouseEvent){
      const item=e.target instanceof Element && e.target.closest("button, a, [role=button], .od-line, .focus-row, tbody tr, li");
      if(!item || reduced() || item.closest(".group-head, dialog"))return;
      const box=item.getBoundingClientRect();
      const wave=document.createElement("i");
      wave.className="hud-ripple";
      wave.setAttribute("aria-hidden","true");
      wave.style.left=(e.detail?e.clientX:box.x+box.width/2)+"px";
      wave.style.top=(e.detail?e.clientY:box.y+box.height/2)+"px";
      document.body.append(wave);
      wave.animate([{opacity:.8,transform:"scale(.1)"},{opacity:0,transform:"scale(1)"}],
        {duration:390,easing:"ease-out"}).finished.finally(()=>wave.remove());
    }
    document.addEventListener("click",hit,true);
    return ()=>document.removeEventListener("click",hit,true);
  },[]);
  // The light follows the mouse on its own layer: one transform per frame at most.
  const beam=useRef<HTMLElement>(null);
  useEffect(()=>{
    if(!matchMedia("(hover: hover) and (pointer: fine)").matches)return;
    let frame=0, x=0, y=0;
    function move(e:PointerEvent){
      x=e.clientX; y=e.clientY;
      frame||=requestAnimationFrame(()=>{
        frame=0;
        const el=beam.current;
        if(!el)return;
        el.toggleAttribute("data-on",!reduced());
        if(!reduced())el.style.transform=`translate3d(${x}px,${y}px,0)`;
      });
    }
    const leave=()=>beam.current?.removeAttribute("data-on");
    window.addEventListener("pointermove",move,{passive:true});
    document.documentElement.addEventListener("pointerleave",leave);
    return ()=>{
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove",move);
      document.documentElement.removeEventListener("pointerleave",leave);
    };
  },[]);
  return <div className="hud-sky" aria-hidden="true"><b className="hud-beam" ref={beam}/>
    {PACKETS.map((col,n)=><i key={n} style={{"--col":col,"--n":n} as CSSProperties}/>)}
  </div>;
}
