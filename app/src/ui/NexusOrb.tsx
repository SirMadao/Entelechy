import { onMotionChange, reducedMotion } from "../motion";
import { bloom } from "./NexusBloom";
import { useEffect, useRef } from "react";
import { voiceLevel } from "../nexus/speech";

export function Mic() {
  return <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M9 22h6"/>
  </svg>;
}

const tau = 2 * Math.PI;
const {sin,cos} = Math;

// Precompute the unit sphere once. Project each point once per frame, and
// split the near and far edges into two strokes for depth.
const lines=Array.from({length:35},(_,line)=>
  Array.from({length:41},(_,j)=>{
    const a=(line<20 ? line/20 : j/40)*tau;
    const b=((line<20 ? j/40 : (line-19)/16)-.5)*Math.PI;
    return [cos(a)*cos(b),sin(b),sin(a)*cos(b)] as const;
  })
);
function mesh(c:CanvasRenderingContext2D,t:number,r:number){
  const tilt=.32+.22*sin(t), ct=cos(tilt), st=sin(tilt), ca=cos(t), sa=sin(t);
  const front=new Path2D(), back=new Path2D();
  for(const line of lines){
    let previous:Path2D|undefined;
    for(const [x,y,z] of line){
      const depth=x*sa+z*ca;
      const path=depth*ct+y*st>0?front:back;
      const u=r*(x*ca-z*sa),v=r*(y*ct-depth*st);
      if(previous===path)path.lineTo(u,v);else path.moveTo(u,v);
      previous=path;
    }
  }
  c.save();
  c.rotate(-.3);
  c.strokeStyle="#80faff";
  c.lineWidth=.8;
  c.globalAlpha=.18;c.stroke(back);
  c.globalAlpha=.71;c.stroke(front);
  c.restore();
}

// Avoid synchronously compiling shaders on the UI thread. Keep only the
// newest frame while the GPU is busy, including the single reduced-motion frame.
function startBloom(canvas:HTMLCanvasElement){
  if(!canvas.transferControlToOffscreen || typeof Worker==="undefined")return bloom(canvas);
  let worker:Worker|undefined;
  try{
    worker=new Worker(new URL("./bloomRenderer.ts",import.meta.url),{type:"module"});
    const target=canvas.transferControlToOffscreen();
    let busy=true;
    let pending:[number,number,number]|undefined;
    worker.onmessage=()=>{
      if(!pending){busy=false;return;}
      worker?.postMessage(pending);
      pending=undefined;
    };
    worker.postMessage(target,[target]);
    return {
      paint(t:number,pulse:number,age:number){
        if(busy){pending=[t,pulse,age];return;}
        busy=true;
        worker?.postMessage([t,pulse,age]);
      },
      dispose(){worker?.terminate();}
    };
  }catch{
    worker?.terminate();
    return undefined;
  }
}

export function Orb({phase}:{phase:string}) {
  const light=useRef<HTMLCanvasElement>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  const state=useRef(phase);
  state.current=phase;
  useEffect(()=>{
    const el=canvas.current!;
    const glow=light.current!;
    const size=Math.min(720,Math.ceil(innerWidth*1.35));
    el.width=el.height=size;
    glow.width=glow.height=Math.min(size,320);
    let fx:ReturnType<typeof bloom>;
    const began=performance.now();
    const c=el.getContext("2d")!;
    const reduced={get matches(){return reducedMotion();}};
    let frame=0, last=0, angle=0, pulse=0;
    let release:(()=>void)|undefined;
    let analyser:AnalyserNode|undefined;
    const data=new Uint8Array(128);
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
    function draw(ms:number) {
      const calm=reduced.matches;
      if(!calm) frame=requestAnimationFrame(draw);
      if(!calm && ms-last<15)return;
      const dt=Math.min(120,ms-last)/1000;
      last=ms;
      const listening=!calm && state.current==="Listening";
      const thinking=!calm && state.current==="Thinking";
      const speaking=!calm && state.current==="Speaking";
      if(listening && !release)monitor();
      if(!listening)release?.();
      data.fill(0);
      analyser?.getByteFrequencyData(data);
      let sum=0;
      c.beginPath();
      if(listening)for(let i=1;i<35;i++)sum+=data[i]!;
      const volume=Math.min(1,sum/3400);
      pulse=calm?0:pulse*.66+.34*(speaking ? voiceLevel():volume);
      if(!calm)angle+=dt*(thinking?1.65:.24);
      fx?.paint(angle,pulse,calm?1:(ms-began)/1000);
      c.setTransform(el.width/480,0,0,el.height/480,el.width/2,el.height/2);
      c.clearRect(-240,-240,480,480);
      c.globalCompositeOperation="lighter";
      c.lineWidth=1;
      function halo(r:number,colour:string){
        const g=c.createRadialGradient(0,0,0,0,0,r);
        g.addColorStop(0,colour);g.addColorStop(1,"transparent");
        c.fillStyle=g;c.fillRect(-r,-r,r*2,r*2);
      }
      halo(222,"#0066dc75");
      c.beginPath();
      c.strokeStyle="#6bdcff73";
      for(let i=0;i<98;i++){
        const a=i*2.4+angle*.13;
        const r=98+((i*73-(thinking?angle*88:0))%132+132)%132;
        c.moveTo(cos(a)*r,sin(a)*r);
        c.lineTo(cos(a)*(r+(thinking?13:1)),sin(a)*(r+(thinking?13:1)));
      }
      c.stroke();
      for(let i=0;i<6;i++){
        c.save();
        c.rotate(angle*(i%2?1:-1)*(i+1)*.32+i);
        if(i<3)c.scale(1,.55+.26*sin(angle+i*2));
        c.strokeStyle=i===3?"#ffb052":i===6?"#489ec1":"#41cfff";
        c.lineWidth=[1.5,1,2,3,1,3,7][i]!;
        c.globalAlpha=i===6 ? .7:.86;
        c.setLineDash([[80,4,7,5],[120,10],[42,5,60,50],[39,6,10,108],[6,4],[93,10,28,120],[1,6]][i]!);
        c.beginPath();c.arc(0,0,[171,185,153,137,158,182,204][i]!,0,tau);c.stroke();
        c.restore();
      }
      if(listening)for(let i=0;i<128;i++){
        const a=tau*i/128,r=188+data[Math.abs(i-64)]!*.16;
        c.strokeStyle="#8dffff";c.lineWidth=2;
        c.moveTo(186*cos(a),186*sin(a));c.lineTo(r*cos(a),r*sin(a));
      }
      if(listening)c.stroke();
      const r=100+12*pulse;
      halo(r*1.45,"#007fffa8");
      mesh(c,angle*1.6,r);
      c.strokeStyle="#75ffff";c.lineWidth=1.3;
      c.beginPath();c.arc(0,0,r,0,tau);c.stroke();
      halo(60+pulse*70,"#00eaff");
      halo(24+pulse*20,"#ffffff");
    }
    function restart(){cancelAnimationFrame(frame);draw(performance.now());}
    restart();
    // Let the wireframe and compositor rings appear before shader setup.
    let warm=requestAnimationFrame(()=>{
      warm=requestAnimationFrame(()=>{
        fx=startBloom(glow);
        if(reduced.matches)restart();
      });
    });
    const unwatch=onMotionChange(restart);
    return ()=>{cancelAnimationFrame(warm);fx?.dispose();cancelAnimationFrame(frame);release?.();unwatch();};
  },[]);
  return <div className="nx-orb" aria-hidden="true"><canvas ref={canvas} width="800" height="800"/><canvas className="nx-bloom" ref={light} width="512" height="512"/><i className="nx-gyro"/></div>;
}
