import { bloom } from "./NexusBloom";

/** `run` goes up each time Nexus opens, which replays the ignition flash. */
export type Signal={phase:string; calm:boolean; run:number; level:number; data:Uint8Array};
export type SceneStart={surface:OffscreenCanvas; glow:OffscreenCanvas; signal:Signal};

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
function mesh(c:CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,t:number,r:number){
  const tilt=.32+.22*sin(t), ct=cos(tilt), st=sin(tilt), ca=cos(t), sa=sin(t);
  const front=new Path2D(), back=new Path2D();
  for(const line of lines){
    let previous:Path2D|undefined, lastX=0, lastY=0, lastDepth=0;
    for(const [x,y,z] of line){
      const depth=x*sa+z*ca;
      const zView=depth*ct+y*st;
      const path=zView>0?front:back;
      const u=r*(x*ca-z*sa),v=r*(y*ct-depth*st);
      // Join both strokes at the horizon, even between sampled vertices.
      if(!previous) path.moveTo(u,v);
      else {
        if(previous!==path){
          const f=lastDepth/(lastDepth-zView);
          const xEdge=lastX+(u-lastX)*f, yEdge=lastY+(v-lastY)*f;
          previous.lineTo(xEdge,yEdge);
          path.moveTo(xEdge,yEdge);
        }
        path.lineTo(u,v);
      }
      lastX=u; lastY=v; lastDepth=zView;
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

/** `onLost`: called if the graphics chip is reset, and the caller starts a new scene. Without it, this one mends itself. */
export function scene(el:HTMLCanvasElement|OffscreenCanvas, glow:HTMLCanvasElement|OffscreenCanvas, initial:Signal, onLost?:()=>void){
  const c=el.getContext("2d") as CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D;
  if(!c)throw new Error("Canvas unavailable");
  let signal=initial, frame=0, last=0, angle=0, pulse=0, speed=.24;
  const bands=new Float32Array(initial.data.length);
  let began=performance.now();
  // A slow graphics chip gets a smaller canvas rather than fewer frames.
  let late=0, drawn=0;
  let fx:ReturnType<typeof bloom>;
  function draw(ms:number){
      const {calm,phase,level,data}=signal;
      if(!calm)frame=requestAnimationFrame(draw);
      // Caps very fast screens near 60-80 frames a second. 14 ms made 75 and 144 Hz screens skip unevenly.
      if(!calm && last && ms-last<10)return;
      if(!calm && last){
        drawn++;
        if(ms-last>25)late++;
        if(drawn===60){
          if(late>24 && el.width>320)el.width=el.height=Math.round(el.width*.75);
          drawn=late=0;
        }
      }
      const dt=Math.min(.12,Math.max(0,(ms-last)/1000));
      last=ms;
      const listening=!calm && phase==="Listening";
      const thinking=!calm && phase==="Thinking";
      speed+=((thinking?2:.24)-speed)*(1-Math.exp(-dt*6));
      pulse=calm?0:pulse+(level-pulse)*(1-Math.exp(-dt*18));
      if(!calm)angle+=dt*speed;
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
        c.strokeStyle=i===3?"#ffb052":"#41cfff";
        c.lineWidth=[1.5,1,2,3,1,3,7][i]!;
        c.globalAlpha=.86;
        c.setLineDash([[80,4,7,5],[120,10],[42,5,60,50],[39,6,10,108],[6,4],[93,10,28,120],[1,6]][i]!);
        c.beginPath();c.arc(0,0,[171,185,153,137,158,182,204][i]!,0,tau);c.stroke();
        c.restore();
      }
      c.beginPath();
      if(listening){
        const blend=1-Math.exp(-dt*18);
        for(let i=0;i<bands.length;i++) bands[i]=bands[i]!+(data[i]!-bands[i]!)*blend;
        c.strokeStyle="#8dffff";c.lineWidth=2;
      }
      if(listening)for(let i=0;i<128;i++){
        const a=tau*i/128,r=188+bands[Math.abs(i-64)]!*.16;
        c.moveTo(186*cos(a),186*sin(a));c.lineTo(r*cos(a),r*sin(a));
      }
      if(listening)c.stroke();
      // Opposed transmission arcs follow the existing speech envelope.
      if(!calm && phase==="Speaking"){
        c.save();
        c.globalAlpha=.25+pulse*.7;
        c.lineWidth=2;
        c.beginPath();
        for(let i=0;i<96;i++){
          const a=tau*i/96;
          const amplitude=pulse*(.6+.4*sin(6*a+angle*9));
          c.moveTo(121*cos(a),121*sin(a));
          const reach=123+amplitude*26;
          c.lineTo(reach*cos(a),reach*sin(a));
        }
        c.stroke();
        c.restore();
      }
      const r=100+12*pulse+(listening ? 3*sin(ms/500) : 0);
      halo(r*1.45,"#007fffa8");
      mesh(c,angle*1.6,r);
      // The inner containment ring and its three orbiting beacons.
      c.save();
      c.rotate(-angle*1.7);
      c.lineWidth=1.5;
      c.strokeStyle="#70eaff";
      for(let k=0;k<3;k++){
        c.rotate(tau/3);
        c.beginPath();
        c.arc(0,0,116,.06,1.45);
        c.stroke();
        c.fillStyle="#ceffff";
        c.beginPath();c.arc(116,0,2.3,0,tau);c.fill();
      }
      c.restore();
      c.strokeStyle="#75ffff";c.lineWidth=1.3;
      c.beginPath();c.arc(0,0,r,0,tau);c.stroke();
      halo(60+pulse*70,"#00eaff");
      halo(24+pulse*20,"#ffffff");
    }

  draw(began);
  // The renderer outlives many openings, so it has to survive the GPU being reset (sleep, driver update).
  // Asking for the glow back (preventDefault) on a canvas handed to a worker crashes the whole page in Chromium, so there it is started again instead.
  const lost=(e:Event)=>{fx=undefined;if(onLost)onLost();else e.preventDefault();};
  const restored=()=>{fx=bloom(glow);if(signal.calm)draw(performance.now());};
  glow.addEventListener("webglcontextlost",lost);
  glow.addEventListener("webglcontextrestored",restored);
  const warm=requestAnimationFrame(()=>{
    fx=bloom(glow);
    if(signal.calm)draw(performance.now());
  });
  return {
    update(next:Signal){
      const changed=signal.calm!==next.calm;
      if(next.phase!==signal.phase) bands.fill(0);
      if(next.run!==signal.run){began=performance.now();drawn=late=0;}
      signal=next;
      if(changed){cancelAnimationFrame(frame);last=0;draw(performance.now());}
    },
    dispose(){glow.removeEventListener("webglcontextlost",lost);glow.removeEventListener("webglcontextrestored",restored);cancelAnimationFrame(warm);cancelAnimationFrame(frame);fx?.dispose();}
  };
}
