import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { db } from "../state";
import { getMeta, setMeta } from "../db/write";
import { languageLayerOn, nexusStatus, setLanguageLayer, type NexusStatus } from "../nexus/nexus";
import { canSpeak, clampRate, listenPrivacy, listenForWakeWord, loadVoices, MAX_RATE, MIN_RATE, pickVoice, prepareOnDevice, setVoicePrefs, recentLine, speak, speakingLine, VOICE_KEY, voiceChoices, voicePrefs, type ListenPrivacy, type VoicePrefs, type WakeOptions, type WakeListener } from "../nexus/speech";
import { briefingMode, setBriefingMode, type BriefingMode } from "../nexus/briefing";
import { spending } from "./NexusSource";
import { paidVoiceProblem, retryPaidVoice } from "../nexus/paidVoice";
import { creditsLeft, PAID_VOICE, type VoiceStatus } from "../../../shared/src/nexus/voice";

const key="nexus.wake";
let wake={enabled:false,message:""};
const changes=new EventTarget();
function subscribe(fn:()=>void) {
  changes.addEventListener("change",fn);
  return ()=>changes.removeEventListener("change",fn);
}
function update(enabled:boolean,message=""){
  wake={enabled,message};
  changes.dispatchEvent(new Event("change"));
}
function usePreference(){
  return useSyncExternalStore(subscribe,()=>wake);
}

export function useWake(active:boolean, handlers:Pick<WakeOptions,"onWake"|"onCommand"|"onHeard"|"onStop">, wakeCycle:number) {
  const callbacks=useRef(handlers);
  callbacks.current=handlers;
  const {enabled}=usePreference();
  const listener=useRef<WakeListener|null>(null);
  useEffect(()=>{
    let live=true;
    void getMeta<boolean>(db,key).then(async stored=>{
      if(!live||!stored) return;
      const privacy=await listenPrivacy();
      if(live) update(privacy==="on-device");
    }).catch(()=>{if(live)update(false,"Could not read wake settings.");});
    return ()=>{live=false;};
  },[]);
  useEffect(()=>{
    if(!active||!enabled) return;
    let stopped=false;
    let watcher:WakeListener|null=null;
    function fail(message:string){
      if(!stopped) update(false,message+" Tap the switch to retry.");
    }
    void listenForWakeWord({
      onWake:()=>{if(!stopped) callbacks.current.onWake();},
      onHeard:s=>{if(!stopped) callbacks.current.onHeard?.(s);},
      onCommand:s=>{if(!stopped) callbacks.current.onCommand(s);},
      speaking:speakingLine,
      recent:recentLine,
      onStop:()=>{if(!stopped) callbacks.current.onStop?.();},
      onError:fail
    }).then(w=>{if(stopped) w?.stop(); else listener.current=watcher=w;}).catch(()=>fail("Could not start listening."));
    return ()=>{stopped=true;listener.current=null;watcher?.stop();};
  },[enabled,active,wakeCycle]);
  return listener;
}

const PAID="paid";
const SAMPLE="Good evening, Daniel. Everything is in order, sir.";

/** Whether the paid voice is set up, and the credits left (D-091). */
async function paidStatus():Promise<VoiceStatus|null>{
  try {
    const r=await fetch("/api/nexus/voice",{credentials:"same-origin"});
    return r.ok ? await r.json() as VoiceStatus : null;
  } catch {return null;}
}

/** Pick Nexus's voice and how fast it talks. Saved on this device only, since voices differ per device. */
function VoiceSettings(){
  const [voices,setVoices]=useState<SpeechSynthesisVoice[]>([]);
  const [p,setP]=useState<VoicePrefs>(voicePrefs());
  const [paid,setPaid]=useState<VoiceStatus|null>(null);
  const [problem,setProblem]=useState(paidVoiceProblem());
  useEffect(()=>{
    let live=true;
    const refresh=()=>void loadVoices().then(v=>{if(live)setVoices(v);});
    refresh();
    void paidStatus().then(s=>{if(live)setPaid(s);});
    void getMeta<VoicePrefs>(db,VOICE_KEY).then(stored=>{if(live&&stored){setVoicePrefs(stored);setP(stored);}}).catch(()=>{});
    if(canSpeak()) speechSynthesis.addEventListener("voiceschanged",refresh);
    return ()=>{live=false;if(canSpeak()) speechSynthesis.removeEventListener("voiceschanged",refresh);};
  },[]);
  if(!canSpeak()) return null;
  const choices=voiceChoices(voices);
  const current=pickVoice(voices,p.name);
  const rate=clampRate(p.rate);
  function save(next:VoicePrefs){
    setP(next);setVoicePrefs(next);
    void setMeta(db,VOICE_KEY,next).catch(()=>{});
  }
  const usesPaid=!!paid?.configured && !p.free;
  async function hear(){
    retryPaidVoice();
    setProblem("");
    await speak(SAMPLE).catch(()=>{});
    if(!usesPaid) return;
    setProblem(paidVoiceProblem());
    setPaid(await paidStatus() ?? paid);
  }
  return <>
    <label className="row">Voice{" "}
      <select value={usesPaid?PAID:current?.name??""} onChange={e=>save(e.target.value===PAID?{...p,free:false}:{...p,free:true,name:e.target.value})}>
        {paid?.configured && <option value={PAID}>{PAID_VOICE.name} (ElevenLabs)</option>}
        {!choices.length && <option value="" disabled>No voices available</option>}
        {choices.map(v=><option key={v.name} value={v.name}>{v.name}</option>)}
      </select>
    </label>
    <label className="row">Speed{" "}
      <input type="range" min={MIN_RATE} max={MAX_RATE} step={0.05} value={rate}
        onChange={e=>save({...p,rate:Number(e.target.value)})}/>
      <span className="mono">{rate.toFixed(2)}×</span>
    </label>
    <button onClick={()=>void hear()}>Hear Nexus</button>
    {usesPaid && <>
      <p className="mono cyan">{paid.credits?creditsLeft(paid.credits):"Voice credits unavailable"}</p>
      <p className="muted">What Nexus says aloud is sent to ElevenLabs to be spoken. Repeated lines are free. If credits run out or it is slow, Nexus uses this device’s own voice.</p>
      {problem && <p role="status">{problem} Nexus used this device’s own voice.</p>}
    </>}
    {!usesPaid && current && !/Natural/i.test(current.name) && /Edg\//.test(navigator.userAgent) &&
      <p className="muted">Edge’s “Online (Natural)” voices sound best. If none are listed, check you are online.</p>}
  </>;
}

/** Whether Nexus speaks first. Saved on this device only, so the PC can talk while the phone stays quiet. */
function BriefingSettings({wake}:{wake:boolean}){
  const [mode,setMode]=useState<BriefingMode>();
  useEffect(()=>{
    let live=true;
    void briefingMode(db).then(m=>{if(live)setMode(m);}).catch(()=>{});
    return ()=>{live=false;};
  },[wake]);
  return <>
    <label className="row">Briefings{" "}
      <select value={mode??"show"} disabled={!mode} onChange={e=>{
        const next=e.target.value as BriefingMode;
        setMode(next);
        void setBriefingMode(db,next).catch(()=>{});
      }}>
        <option value="speak">Read aloud</option>
        <option value="show">Show only</option>
        <option value="off">Off</option>
      </select>
    </label>
    <p className="muted">Nexus tells you about your day when you first open Entelechy, ten minutes before something starts, and what tomorrow holds in the evening. None of it is sent to the AI.</p>
  </>;
}

export function NexusSettings(){
  const [layer,setLayer]=useState<boolean>();
  const [status,setStatus]=useState<NexusStatus|null>();
  const [privacy,setPrivacy]=useState<ListenPrivacy>();
  const [busy,setBusy]=useState(false);
  const [error,report]=useState("");
  const {enabled,message}=usePreference();
  useEffect(()=>{
    void languageLayerOn(db).then(setLayer).catch(()=>report("Could not read the language setting."));
    void nexusStatus().then(s=>setStatus(s?.source?s:null)).catch(()=>setStatus(null));

  },[]);
  async function run(fn:()=>Promise<void>){
    setBusy(true);report("");
    try { await fn(); } catch {report("Could not update Nexus. Please try again.");}
    finally {setBusy(false);}
  }
  async function toggle(){
    if(!enabled){
      const check=await listenPrivacy();
      setPrivacy(check);
      if(check!=="on-device") return;
    }
    await setMeta(db,key,!enabled);
    update(!enabled);
  }
  return <section className="panel" aria-label="Nexus settings">
    <h2>Nexus</h2>
    <label className="row"><input type="checkbox" role="switch" checked={!!layer} disabled={busy||layer===undefined}
      onChange={()=>run(async()=>{await setLanguageLayer(db,!layer);setLayer(!layer);})}/>Language layer</label>
    <p className="muted">Core runs locally. When enabled, unmatched commands, weekly summaries and any schedule photo you choose can go to Anthropic.</p>
    <VoiceSettings/>
    <BriefingSettings wake={enabled}/>
    <p className="mono cyan">{status===undefined?"Checking spending…":status?spending(status):"Spending unavailable"}</p>
    {status?.configured===false && <p>Language service not configured. Core is available.</p>}
    <label className="row"><input role="switch" type="checkbox" checked={enabled} disabled={busy||(!enabled&&!!privacy&&privacy!=="on-device")}
      onChange={()=>run(toggle)}/>Hey Nexus</label>
    {(!privacy||privacy==="on-device") && <p>Listen for “Hey Nexus” or “Yo Nexus” on this device while Entelechy is open.</p>}
    {/Windows/.test(navigator.userAgent) && <p className="muted">To bring Entelechy to the front when it is minimised or behind other windows, <a href="/nexus-helper.cmd" download="nexus-helper.cmd">download the Windows helper</a> and double-click it once. It listens with Windows’ own offline speech, and can also switch Vivaldi workspaces: “Hey Nexus, open my reading workspace”. Ctrl+Alt+N also calls Nexus.</p>}
    {privacy==="can-download" && <button disabled={busy} onClick={()=>run(async()=>{
      if(await prepareOnDevice()) setPrivacy(await listenPrivacy());
      else report("Speech download did not complete. Try again.");
    })}>Download on-device speech</button>}
    {privacy==="browser-service" && <p>Hey Nexus stays off because this browser uses an online speech service.</p>}
    <p className="muted">Opening #/nexus or tapping the iPhone mic may send audio to your browser’s speech service when local recognition is unavailable.</p>
    {privacy==="none" && <p>Speech recognition is unavailable.</p>}
    {(message||error)&&<p role="alert">{error||message}</p>}
  </section>;
}
