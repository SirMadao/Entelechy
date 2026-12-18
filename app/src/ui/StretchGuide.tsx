import { useEffect, useState } from "react";
import type { Move, StretchKind } from "../../../shared/src/athlete";
import "./StretchGuide.css";

function pair(name:string, first="left") {
  return [first, first==="left"?"right":"left"].map(side=>name+" "+side);
}
function timed(names:string[], seconds=30):Move[] {
  return names.map(name=>({name,seconds}));
}
export const original = {
  morning: [...timed(["Warm-up"],60), ...timed(["Child's pose","Seal",...pair("Child's pose"),...pair("Pigeon","right"),
    ...pair("Couch stretch","right"),...pair("Criss-cross and reach"),"Frog stretch",...pair("Quad stretch"),
    "Seated hamstring stretch",...pair("Wide-leg hamstring","right"),"Downward dog","Sit on heels",
    ...pair("Calf stretch"),"Sit on heels with raise","Sit on toes (start with 10–15s)"])],
  night: timed([...pair("Seated hamstring","right"),...pair("Seated split","right"),...pair("Seated split, hands overhead"),
    ...pair("Seated side opener"),...pair("Runner's lunge"),...pair("Hip flexor stretch"),...pair("Kneeling quad stretch"),
    ...pair("Resting pigeon"),...pair("Calf stretch"),...pair("Knee to chest"),"Groin stretch",...pair("Thread the needle"),...pair("Spine twists")])
};

// General movement before sport-specific activation. See the training notes in the editor.
export const athlete = {
  morning: [...timed(["Easy walk"],180),...timed(["Brisk march"],120),...timed([...pair("Ankle rocks"),...pair("Leg swings"),
    "Hip circles","Side steps","Reverse lunges","Calf raises","High knee march","Lateral shuffle",...pair("Ankle rocks"),...pair("Leg swings"),"Side steps","Calf raises","High knee march","Lateral shuffle"])],
  night: [...timed(["Easy walk"],300),...timed([...pair("Calf stretch"),...pair("Quad stretch"),...pair("Hip flexor stretch"),
    ...pair("Lying hamstring"),...pair("Figure-four stretch"),"Butterfly","Child's pose",...pair("Knee to chest"),...pair("Lying twist"),"Seated forward fold","Legs up the wall"])]
};

// Each drawing uses the same 160 x 112 stage. Coordinates mark head, fixed
// segments and the moving limb or spine at each end of its motion.
type Pose = [string,number,number,string,string,string?,string?];
const upright="M80 27V60M80 32L63 56M80 32L97 56";
const stand="M80 60L68 100M80 60L92 100";
const walk:Pose=["Keep an easy rhythm and let your arms swing.",80,16,"M80 27V60",
  "M80 33L62 51M80 33L98 46M80 60L68 78L56 98M80 60L92 78L102 98",
  "M80 33L98 46M80 33L62 51M80 60L92 78L102 98M80 60L68 78L56 98","2s"];
const march:Pose=["Stay tall and alternate knees at a comfortable height.",80,16,upright,
  "M80 60L55 60L55 83M80 60L85 80L85 101","M80 60L75 80L75 101M80 60L105 60L105 83","2s"];
const side:Pose=["Keep your knees soft. Step sideways and change direction regularly.",80,18,upright,
  "M80 60L58 76L46 99M80 60L89 76L94 99","M80 60L71 76L66 99M80 60L102 76L114 99","2s"];
const child:Pose=["Sit back towards your heels and reach forwards.",111,86,"M36 98H67L44 82Q65 58 99 79","M93 77L140 98"];
const lunge="M77 58L110 58L110 98H123M77 58L52 97H20";
const supine="M33 96H90";
const poses:Record<string,Pose> = {
  "Easy walk":walk, "Brisk march":march, "High knee march":march,
  "Ankle rocks":["Keep the front heel down. Guide the knee over the toes.",77,17,"M77 28V59L45 98H17M77 59L92 56","M92 56L111 64L110 99H130","M92 56L123 68L110 99H130"],
  "Leg swings":["Hold a support. Swing gently forwards and backwards.",80,16,upright+"M80 60V100","M80 60L42 81","M80 60L116 85","2s"],
  "Hip circles":["Hands on hips. Make small circles in both directions.",80,16,"M80 30L60 42L74 55M80 30L100 42L86 55","M80 27L73 58L61 100M73 58L99 100","M80 27L87 58L61 100M87 58L99 100"],
  "Side steps":side, "Lateral shuffle":side,
  "Reverse lunges":["Step back, bend both knees slightly and return. Alternate legs.",80,16,upright,"M80 60L67 80L65 100M80 60L92 80L94 100","M80 60L52 84L31 100M80 60L106 66L106 100"],
  "Calf raises":["Use support. Rise onto the balls of your feet and lower slowly.",80,16,upright,"M80 60L70 100H82M80 60L94 100H106","M80 60L67 95L82 100M80 60L91 95L106 100"],
  "Calf stretch":["Keep the back heel grounded and the back leg straight.",102,18,"M96 29L74 60L104 65L109 99M93 34L132 36V100","M74 60L35 99H48"],
  "Quad stretch":["Use support. Bring your heel towards your seat, knees close.",80,16,"M80 27V60L85 100M80 34H117V101","M80 60L78 84L55 63M80 34L55 63"],
  "Hip flexor stretch":["Keep the torso tall. Shift forwards slightly over the front foot.",77,16,lunge,"M77 27V58M77 33L98 56"],
  "Lying hamstring":["Support the thigh below the knee. Extend the raised leg gently.",21,93,supine+"M90 96L116 70L140 96","M90 96L96 29M40 96L64 67L92 67"],
  "Figure-four stretch":["Rest one ankle on the opposite thigh. Draw the thigh towards you.",21,93,supine+"M90 96L67 54L108 44","M90 96L109 62L71 62M39 96L71 66"],
  "Butterfly":["Soles together. Let the knees settle without pushing.",80,28,"M80 40V76M80 46L67 90H93L80 46","M80 76L36 70L80 95L124 70Z"],
  "Child's pose":child,
  "Side reach in child’s pose":["Top view. Walk the hands to the side and keep the hips back.",59,39,"M80 88L65 99L60 75M80 88L95 99L100 75M80 88L65 51","M55 54L29 17M75 49L48 11"],
  "Cat-cow":["On hands and knees, gently round and release your back.",119,53,"M54 58V96H24M105 58V96","M54 58Q80 22 105 58","M54 58Q80 77 105 58"],
  "Neck rolls":["Gently tilt from side to side within a comfortable range.",80,16,upright+stand,"M61 19Q80 36 99 19","M61 15Q80 29 99 15"],
  "Shoulder rolls":["Roll the shoulders slowly and keep the arms relaxed.",80,16,"M80 27V60"+stand,"M61 60L67 35H93L99 60","M61 56L67 28H93L99 56"],
  "Standing forward fold":["Soften your knees and hinge at the hips.",101,68,"M70 49L64 98M70 49L80 98","M70 49Q89 28 99 54L100 95"],
  "World's greatest stretch":["From a lunge, turn the chest and reach one arm upwards.",106,43,lunge+"M77 58L96 51L96 97","M96 51L85 12"],
  "Seated forward fold":["Hinge from the hips towards the legs.",105,58,"M52 96H136V85","M52 96L94 63L129 89"],
  "Lying twist":["Keep shoulders down and let bent knees turn to one side.",80,15,"M80 26V65M26 35H134","M80 65L111 78L86 102M80 69L105 82L80 105"],
  "Legs up the wall":["Rest your legs against the wall.",29,93,"M108 10V98H12","M41 95H103V24"],
  "Seal":["Press the floor gently and lift the chest only as far as comfortable.",110,40,"M22 98H77Q101 97 107 53","M106 58L118 98"],
  "Downward dog":["Reach the hips up and back.",105,69,"M24 98L71 37","M71 37L109 76L137 98"],
  "Knee to chest":["Support one bent knee and draw it gently towards you.",21,93,supine+"M90 96H147","M90 96L58 60L100 70M37 96L58 60"],
  "Runner's lunge":["Keep the front foot planted and reach the rear heel back.",111,52,"M15 98L74 60L109 63V98","M74 60L100 55L98 98"],
  "Pigeon":["Rest with one leg folded in front and the other extended behind.",85,25,"M85 37L78 85L16 98M85 44L114 98","M78 85L122 94L86 99"],
  "Resting pigeon":["Fold gently over your front leg. Use support if needed.",114,72,"M16 98L75 86L105 77L143 98","M75 86L110 93L79 99"],
  "Couch stretch":["Use padding under the rear knee and a low support for the shin.",72,15,"M72 26V60L106 60V98M72 35L99 57M35 98V40","M72 60L39 98V56"],
  "Kneeling quad stretch":["Stay upright and gently bring the back foot towards you.",72,15,"M72 26V60L106 60V98","M72 60L39 98L36 61M72 35L36 61"],
  "Criss-cross and reach":["Keep both sitting bones grounded as you reach across.",58,37,"M80 80L44 88L94 99M80 80L116 88L66 99M80 80L63 48","M63 48L24 73M63 48Q58 14 23 32"],
  "Frog stretch":["Top view. Support yourself on the forearms and keep the knees comfortably apart.",80,17,"M80 29V68M80 34H59V12M80 34H101V12","M80 68H38V98M80 68H122V98"],
  "Seated hamstring":["Keep the extended leg relaxed as you hinge forwards.",49,53,"M80 92L112 73L85 85M80 92L57 61L21 91","M80 92H14V82"],
  "Seated split":["Turn towards the extended leg and hinge gently.",46,56,"M15 99L80 90L145 99","M80 90L55 64L20 94"],
  "Seated split, hands overhead":["Reach both arms beyond the head without forcing the lean.",55,51,"M15 99L80 90L145 99M80 90L62 61","M62 61L29 23M65 60L37 18"],
  "Seated side opener":["Lengthen one side as you reach overhead.",58,48,"M80 95L17 98M80 95L116 84L88 88M80 95L65 58L21 93","M65 58Q64 17 26 36"],
  "Thread the needle":["Reach one arm underneath the supporting arm.",109,87,"M23 98H56V56L98 80M98 80L127 58L137 98","M98 80L64 98"],
  "Sit on heels with raise":["Stay seated on the heels and lift the arms gently.",70,44,"M70 55V83L105 97H49","M70 57L107 66","M70 57L82 14"],
  "Sit on toes (start with 10–15s)":["Begin with 10–15 seconds. Rest for the remainder.",70,22,"M70 34V79L105 98H58M70 44L97 86","M58 98V81"],
  "Sit on heels":["Rest upright over your heels.",70,23,"M70 34V83L105 97H49","M70 44L97 86"],
};
const normal = (s:string)=>s.toLowerCase().replace(/[’']/g,"").replace(/[^a-z0-9]+/g," ").trim();
const aliases:Record<string,string>={"groin stretch":"Butterfly","spine twists":"Lying twist","seated hamstring stretch":"Seated forward fold","child pose":"Child's pose","cat cow stretch":"Cat-cow","downward facing dog":"Downward dog"};
function match(name:string) {
  const key=normal(name).replace(/ (left|right)$/,"");
  return Object.keys(poses).find(x=>normal(x)===key) ?? (Object.hasOwn(aliases,key)?aliases[key]:undefined);
}
export function preference(kind:StretchKind,name:string) {
  return "athlete.guide."+kind+"."+normal(name);
}
export function choice(key:string) {
  try { return localStorage.getItem(key) || ""; } catch { return ""; }
}
function resolve(name:string, picked:string, fraction=0) {
  if (picked) return Object.hasOwn(poses,picked)?picked:undefined;
  if (normal(name)==="warm up") return ["Leg swings","Hip circles","Cat-cow"][Math.min(2,Math.floor(fraction*3))];
  if (normal(name)==="childs pose left" || normal(name)==="childs pose right") return "Side reach in child’s pose";
  return match(name);
}

function Figure({ name, mirror=false, paused=false }: { name:string; mirror?:boolean; paused?:boolean }) {
  const [cue,x,y,fixed,a,b,duration]=poses[name]!;
  const [reduce,setReduce]=useState(true);
  useEffect(()=>{
    const media=window.matchMedia("(prefers-reduced-motion: reduce)");
    const update=()=>setReduce(media.matches);
    update();
    media.addEventListener("change",update);
    return ()=>media.removeEventListener("change",update);
  },[]);
  return <figure className="pose">
    <svg viewBox="0 0 160 112" role="img" aria-label={name+" demonstration"}
      ref={svg=>{if(svg) { if(paused) svg.pauseAnimations(); else svg.unpauseAnimations(); }}}>
      <path d="M10 103H150" stroke="#285b74" />
      <g transform={mirror?"translate(160 0) scale(-1 1)":undefined} fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx={x} cy={y} r="8" stroke="#e2faff"/>
        <path d={fixed} stroke="#beeaff"/>
        <path d={a} stroke="#4cdeff">
          {b && !reduce && <animate attributeName="d" values={[a,b,a].join(";")} dur={duration??"4s"} repeatCount="indefinite" />}
        </path>
      </g>
    </svg>
    <figcaption><b>{name}</b> · {cue}</figcaption>
  </figure>;
}

export function Picker({index,name,picked,change}:{index:number;name:string;picked:string;change:(v:string)=>void}) {
  const guide=resolve(name,picked);
  return <div className="pose-picker">
    <label>Guide {index+1}
      <select value={picked} onChange={e=>change(e.target.value)}>
        <option value="">Automatic · {resolve(name,"")??"No match"}</option>
        <option value="off">Timer only</option>
        {Object.keys(poses).sort().map(p=><option key={p}>{p}</option>)}
      </select>
    </label>
    {guide && <details><summary>Preview {guide}</summary><Figure name={guide} mirror={/right$/i.test(normal(name))}/></details>}
  </div>;
}

export function Dial({kind,move,left,paused,time}:{kind:StretchKind;move:Move;left:number;paused:boolean;time:string}) {
  const fraction=Math.min(1,Math.max(0,left/move.seconds));
  const guide=resolve(move.name,choice(preference(kind,move.name)),1-fraction);
  return <div className="stretch-stage">
    <div className="stretch-dial">
      <svg viewBox="-110 -110 220 220" aria-hidden="true" fill="none" stroke="currentColor">
        <circle r="103" strokeDasharray="1 3" pathLength="400" strokeWidth="4"/>
        <circle r="98" strokeWidth="2" strokeDasharray="16 2 5 2" pathLength="100"/>
        <circle r="90" stroke="#15344b" strokeWidth="5"/>
        <circle r="90" strokeWidth="5" pathLength="1" strokeDasharray="1" strokeDashoffset={1-fraction} transform="rotate(-90)" />
        <circle r="80" strokeWidth="3" strokeDasharray=".4 3.6" pathLength="240" opacity=".55"/>
        <path d="M-4 -109H4L0 -101Z" fill="currentColor"/>
      </svg>
      <span>{paused?"Paused":"Remaining"}</span>
      <div className="ath-number" role="timer">{time}</div>
    </div>
    {guide && <Figure name={guide} mirror={/right$/i.test(normal(move.name))} paused={paused}/>}
  </div>;
}
