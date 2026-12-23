import { motion } from "./motionBudget";
import { onMotionChange, reducedMotion } from "../motion";
import { orbEngine } from "./orbEngine";
import type { Signal } from "./orbScene";
import { useEffect, useRef } from "react";
import { voiceLevel } from "../nexus/speech";

export function Mic() {
  return <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M9 22h6"/>
  </svg>;
}

/** Each opening replays the ignition flash. */
let openings=0;
/** Opening the microphone is slow work; let the opening animation finish first. */
const METER_AFTER_MS=600;

export function Orb({phase,onPaint}:{phase:string;onPaint:(ready:boolean)=>void}){
  const host=useRef<HTMLDivElement>(null);
  const change=useRef<(phase:string)=>void>(()=>{});
  useEffect(()=>{
    const root=host.current!;
    const engine=orbEngine();
    // Kept between openings; the SVG core shows through if it has nothing to draw.
    root.replaceChildren(engine.host);
    const data=new Uint8Array(128);
    let signal:Signal={phase:"Ready",calm:reducedMotion(),run:++openings,data,level:0};
    let release:(()=>void)|undefined, analyser:AnalyserNode|undefined;
    let sample=0, meterSoon=0;
    const began=performance.now();
    let presented=false;
    function reveal(){
      if(presented)return;
      presented=true;
      clearTimeout(deadline);
      onPaint(true);
    }
    const deadline=window.setTimeout(reveal,motion.enter * 6);
    const unpaint=engine.whenPainted(reveal);
    function monitor(){
      let ended=false, stream:MediaStream|undefined, audio:AudioContext|undefined;
      release=()=>{
        ended=true;
        stream?.getTracks().forEach(t=>t.stop());
        void audio?.close();
        analyser=undefined;
        release=undefined;
      };
      // Local metering only, with no recorder or speaker connection.
      if(navigator.mediaDevices?.getUserMedia) void navigator.mediaDevices.getUserMedia({audio:true}).then(s=>{
        stream=s;
        if(ended){s.getTracks().forEach(t=>t.stop());return;}
        audio=new AudioContext();
        const meter=audio.createAnalyser();
        meter.fftSize=256;
        audio.createMediaStreamSource(s).connect(meter);
        analyser=meter;
      }).catch(()=>{stream?.getTracks().forEach(t=>t.stop());});
    }

    // Only audio sampling needs the page. Drawing continues independently.
    let wave:Animation | undefined;
    let peak=false;
    function send(){
      const listening=!signal.calm && signal.phase==="Listening";
      const speaking=!signal.calm && signal.phase==="Speaking";
      data.fill(0);
      if(listening)analyser?.getByteFrequencyData(data);
      let sum=0;
      for(let i=1;i<35;i++)sum+=data[i]!;
      signal.level=speaking?voiceLevel():Math.min(1,sum/3400);
      const ring=root.nextElementSibling;
      if(speaking && ring && signal.level>.15 && !peak && wave?.playState!=="running"){
        wave=ring.animate([{transform:"scale(.8)",opacity:.9},{transform:"scale(1.4)",opacity:0}],
          {duration:motion.enter,easing:motion.easing});
      }
      peak=speaking && signal.level>.15;
      if(!speaking)wave?.cancel();
      engine.update(signal);
      if(listening || speaking)sample=window.setTimeout(send,33);
    }
    let visible=true;
    const visibility=()=>change.current(signal.phase);
    const view=new IntersectionObserver(entries=>{
      visible=!!entries[0]?.isIntersecting;
      visibility();
    });
    view.observe(root);
    document.addEventListener("visibilitychange",visibility);
    change.current=next=>{
      clearTimeout(sample);
      signal={...signal,phase:next,calm:reducedMotion() || !visible || document.hidden};
      if(!signal.calm && next==="Listening"){
        if(!release && !meterSoon)meterSoon=window.setTimeout(()=>{meterSoon=0;monitor();},Math.max(0,METER_AFTER_MS-(performance.now()-began)));
      }
      else {clearTimeout(meterSoon);meterSoon=0;release?.();}
      send();
    };
    const unwatch=onMotionChange(()=>change.current(signal.phase));
    return ()=>{
      wave?.cancel();
      clearTimeout(deadline);clearTimeout(meterSoon);unpaint();
      view.disconnect();document.removeEventListener("visibilitychange",visibility);
      clearTimeout(sample);
      unwatch();release?.();
      // Asleep until the next opening: one still frame, then no drawing at all.
      engine.update({...signal,phase:"Ready",calm:true,level:0});
    };
  },[onPaint]);
  useEffect(()=>change.current(phase),[phase]);
  return <div className="nx-orb" aria-hidden="true">
    <svg viewBox="0 0 480 480" className="nx-seed" fill="none" stroke="var(--accent)">
      <defs>
        <radialGradient id="nx-seed-light">
          <stop stopColor="var(--accent-bright)"/>
          <stop offset=".18" stopColor="var(--accent)" stopOpacity=".7"/>
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0"/>
        </radialGradient>
      </defs>
      <g transform="translate(240 240)">
        <circle r="100" fill="url(#nx-seed-light)" strokeOpacity=".36"/>
        {[-36,36].map(angle=><ellipse key={angle} rx="98" ry="35" opacity=".36" transform={`rotate(${angle})`}/>)}
        <circle r="131" pathLength="120" strokeDasharray=".2 .8" opacity=".6" strokeWidth="4"/>
      </g>
    </svg>
    <div ref={host} className="nx-surface"/>
    <i className="nx-echo"/>
    <svg className="nx-gyro" viewBox="0 0 480 480" fill="none" stroke="var(--accent)">
      <g transform="translate(240 240)">
        <circle r="203" pathLength="180" strokeDasharray=".16 .84" strokeWidth="5" opacity=".7"/>
        {[0,120,240].map(angle=><g key={angle} transform={`rotate(${angle})`}>
          <path d="M0 -198 A198 198 0 0 1 140 -140" strokeWidth="2"/>
          <path d="M0 -198 A198 198 0 0 0 -73 -184" strokeDasharray="2 4" opacity=".6"/>
          <circle cy="-198" r="7" fill="var(--accent)" opacity=".22"/>
          <circle cy="-198" r="3" fill="var(--accent-bright)"/>
        </g>)}
      </g>
    </svg>
    <i className="nx-track"/>
    <svg key={phase} className="nx-aperture" viewBox="-240 -240 480 480" fill="none" stroke="currentColor">
      <circle r="166" pathLength="360" strokeDasharray="8 2 1 2 17 30" strokeWidth="2" />
      {Array.from({ length: 6 }, (_, i) => <g key={i} transform={`rotate(${i * 60})`}>
        <path d="M-34 -188L-19 -176H19L34 -188M-16 -182H16" />
        <path d="M-6 -194H6L0 -187Z" fill="currentColor" />
      </g>)}
    </svg>
    <svg className="nx-sights" viewBox="0 0 480 480" fill="none">
      <g stroke="var(--accent)" transform="translate(240 240)">
        <circle r="230" opacity=".28"/>
        <circle r="225" pathLength="180" strokeDasharray=".12 .88" strokeWidth="4" opacity=".62"/>
        <circle r="224" pathLength="36" strokeDasharray=".04 .96" strokeWidth="9"/>
        {[0,90,180,270].map(a=><g key={a} transform={`rotate(${a})`}>
          <path d="M26 -212 A214 214 0 0 1 132 -168 M168 -132 A214 214 0 0 1 212 -26" opacity=".65"/>
          <path d="M142 -160 L142 -142 L160 -142" stroke="var(--accent-bright)"/>
          <path d="M146 -154 L154 -146" stroke="var(--xp)" strokeWidth="3"/>
        </g>)}
      </g>
      {[0,90,180,270].map(a=><g key={a} transform={`rotate(${a} 240 240)`}>
        <path d="M218 26H232L240 35L248 26H262M240 17V49" stroke="var(--accent-bright)" strokeWidth="1.4"/>
        <path d="M237 20H243L240 26Z" fill="var(--xp)"/>
      </g>)}
    </svg>
  </div>;
}
