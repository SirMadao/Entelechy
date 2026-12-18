import {useEffect,useLayoutEffect,useState} from "react";
import {reducedMotion,useMotion} from "../motion";
import {stageMotion} from "./stageMotion";
import "./Flight.css";

export function Flight({cockpit}:{cockpit:boolean}){
  const {reduced}=useMotion();
  // The media query can change before its event reaches the motion store.
  // Use the current snapshot before painting a newly navigated screen.
  useLayoutEffect(()=>{
    const root=document.documentElement;
    if(reduced)root.dataset.motion="reduced";
    else delete root.dataset.motion;
  });
  const [boot,setBoot]=useState(()=>cockpit && !reducedMotion() && !/nexus|said=/.test(location.href));
  useEffect(()=>{
    if(!boot)return;
    function skip(){setBoot(false);}
    if(!cockpit || reduced)skip();
    const id=setTimeout(skip,1500);
    window.addEventListener("keydown",skip);

    return ()=>{
      clearTimeout(id);
      window.removeEventListener("keydown",skip);

    };
  },[boot,cockpit,reduced]);
  useEffect(()=>reduced ? undefined : stageMotion(),[reduced]);
  if(!boot || reduced || !cockpit)return null;
  return <div className="flight" onAnimationEnd={e=>{if(e.target===e.currentTarget)setBoot(false);}}>
    <div className="beacon" aria-hidden="true"><i/><i/></div>
    <strong aria-label="Entelechy">{Array.from("ENTELECHY",(c,i)=>
      <span key={i} style={{animationDelay:(160+68*i)+"ms"}}>{c}</span>)}</strong>
    <button onClick={()=>setBoot(false)}>Skip</button>
  </div>;
}
