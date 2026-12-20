import {useLayoutEffect, useRef} from "react";
import {onMotionChange,reducedMotion} from "../motion";
import {motion} from "./motionBudget";

/** Reserve the complete paragraph so the action buttons never move while typing. */
export function Reply({text}:{text:string}){
  const paragraph=useRef<HTMLParagraphElement>(null);
  useLayoutEffect(()=>{
    const el=paragraph.current;
    if(!el || reducedMotion() || document.hidden)return;
    const words=Array.from(el.children);
    const step=Math.min(motion.stagger, motion.enter * 4 / Math.max(words.length,1));
    const animations=words.map((word,i)=>word.animate(
      [{opacity:0},{opacity:1}],
      {duration:motion.quick, delay:i*step, fill:"backwards"}
    ));
    const stop=()=>animations.forEach(a=>a.cancel());
    const view=new IntersectionObserver(entries=>{
      if(!entries[0]?.isIntersecting)stop();
    });
    view.observe(el);
    document.addEventListener("visibilitychange",stop);
    const unsubscribe=onMotionChange(stop);
    return ()=>{
      stop();
      view.disconnect();
      unsubscribe();
      document.removeEventListener("visibilitychange",stop);
    };
  },[text]);
  return <p className="nx-reply" ref={paragraph}>
    {text.split(/(\s+)/).map((part,i)=>i%2 ? part : <span key={i}>{part}</span>)}
  </p>;
}
