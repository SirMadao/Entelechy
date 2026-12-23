import {useEffect,useLayoutEffect,useState} from "react";
import {reducedMotion,useMotion} from "../motion";
import {stageMotion} from "./stageMotion";
import "./Flight.css";

const endWait=()=>{delete document.documentElement.dataset.booting;};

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
  // The Cockpit's entrance waits for the title sequence (--gate in machine.css).
  useLayoutEffect(()=>{
    if(!boot || !cockpit || reduced)return;
    document.documentElement.dataset.booting="true";
    const id=setTimeout(endWait,2600);
    return ()=>{clearTimeout(id);endWait();};
  // Not when boot ends: the entrance is still running then.
  },[cockpit,reduced]);
  useEffect(()=>{
    if(!boot)return;
    if(!cockpit || reduced)setBoot(false);
    const id=setTimeout(()=>setBoot(false),1500);
    window.addEventListener("keydown",skip);

    return ()=>{
      clearTimeout(id);
      window.removeEventListener("keydown",skip);

    };
  },[boot,cockpit,reduced]);
  function skip(){endWait();setBoot(false);}
  useEffect(()=>reduced ? undefined : stageMotion(),[reduced]);
  if(!boot || reduced || !cockpit)return null;
  return <div className="flight" onAnimationEnd={e=>{if(e.target===e.currentTarget)setBoot(false);}}>
    <div className="beacon" aria-hidden="true"><i/><i/></div>
    <strong aria-label="Entelechy">{Array.from("ENTELECHY",(c,i)=>
      <span key={i} style={{animationDelay:(160+68*i)+"ms"}}>{c}</span>)}</strong>
    <button onClick={skip}>Skip</button>
  </div>;
}
