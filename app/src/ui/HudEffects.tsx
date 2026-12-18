import { monitorMotion } from "./motionBudget";
import { useEffect, useRef } from "react";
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
      const t=Math.max(0,Math.min(1,(at-began)/460));
      if(t===1 || reduced() || document.hidden || el.closest("[data-sleep]")){el.removeAttribute("data-count");return;}
      el.dataset.count=Math.round(value-(value-start)*(1-t)**3).toLocaleString("en-GB");
      frame=requestAnimationFrame(draw);
    };
    draw(began);
    return ()=>{cancelAnimationFrame(frame);el.removeAttribute("data-count");};
  },[value]);
  return <span className="hud-number" ref={ref}><span>{value.toLocaleString("en-GB")}</span></span>;
}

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
  return <div className="hud-sky" aria-hidden="true"><i/><i/></div>;
}
