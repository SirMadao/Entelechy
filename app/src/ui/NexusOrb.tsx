import { useEffect, useRef } from "react";

export function Mic() {
  return <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M9 22h6"/>
  </svg>;
}

export function Orb({ listening }: { listening:boolean }) {
  const root=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const node=root.current;
    if (!node || !listening || !navigator.mediaDevices?.getUserMedia ||
      matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let ended=false, frame=0;
    let stream:MediaStream|undefined;
    let audio:AudioContext|undefined;
    function release() {
      ended=true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach(t=>t.stop());
      void audio?.close();
      node?.style.removeProperty("--volume");
    }
    // The analyser is local only. Never connect the microphone to a speaker or recorder.
    navigator.mediaDevices.getUserMedia({audio:true}).then(s=>{
      stream=s;
      if(ended) { s.getTracks().forEach(t=>t.stop()); return; }
      audio=new AudioContext();
      const analyser=audio.createAnalyser();
      audio.createMediaStreamSource(s).connect(analyser);
      analyser.fftSize=256;
      const samples=new Uint8Array(256);
      function draw() {
        analyser.getByteTimeDomainData(samples);
        let sum=0;
        for(const v of samples) sum+=(v-128)**2;
        node?.style.setProperty("--volume",String(Math.min(1,Math.sqrt(sum/256)/26)));
        frame=requestAnimationFrame(draw);
      }
      draw();
    }).catch(release);
    return release;
  },[listening]);
  return <div className="nx-orb" ref={root} aria-hidden="true">
    <svg viewBox="0 0 240 240" fill="none" stroke="currentColor">
      <circle cx="120" cy="120" r="112" strokeDasharray="1 4" strokeWidth="5"/>
      <circle cx="120" cy="120" r="104" strokeOpacity=".4"/>
      <g className="nx-spin">
        <circle cx="120" cy="120" r="98" pathLength="360" strokeDasharray="45 4 19 52" strokeWidth="2"/>
        <circle cx="120" cy="120" r="87" pathLength="360" strokeDasharray="24 6 8 82" strokeWidth="4" stroke="var(--xp)"/>
        <path d="M116 12h8l-4 8Z" fill="currentColor"/>
      </g>
      <g className="nx-spin nx-reverse">
        <circle cx="120" cy="120" r="78" pathLength="360" strokeDasharray="12 3" strokeOpacity=".5"/>
        <circle cx="120" cy="120" r="65" pathLength="360" strokeDasharray="74 16" strokeWidth="3"/>
      </g>
    </svg>
    <i/>
    {listening && <div className="nx-wave">{Array.from({length:31},(_,i)=><b key={i} style={{animationDelay:-i*.135+"s"}}/>)}</div>}
  </div>;
}
