import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { db } from "../state";
import { getMeta, setMeta } from "../db/write";
import { languageLayerOn, nexusStatus, setLanguageLayer, type NexusStatus } from "../nexus/nexus";
import { listenPrivacy, listenForWakeWord, prepareOnDevice, type ListenPrivacy, type WakeOptions, type WakeListener } from "../nexus/speech";
import { spending } from "./NexusSource";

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

export function useWake(active:boolean, handlers:Pick<WakeOptions,"onWake"|"onCommand"|"onHeard">) {
  const callbacks=useRef(handlers);
  callbacks.current=handlers;
  const {enabled}=usePreference();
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
      onError:fail
    }).then(w=>{if(stopped) w?.stop(); else watcher=w;}).catch(()=>fail("Could not start listening."));
    return ()=>{stopped=true;watcher?.stop();};
  },[enabled,active]);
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
    <p className="muted">Core runs locally. When enabled, unmatched commands and weekly summaries can go to Anthropic.</p>
    <p className="mono cyan">{status===undefined?"Checking spending…":status?spending(status):"Spending unavailable"}</p>
    {status?.configured===false && <p>Language service not configured. Core is available.</p>}
    <label className="row"><input role="switch" type="checkbox" checked={enabled} disabled={busy||(!enabled&&!!privacy&&privacy!=="on-device")}
      onChange={()=>run(toggle)}/>Hey Nexus</label>
    {(!privacy||privacy==="on-device") && <p>Listen for “Hey Nexus” or “Yo Nexus” on this device while Entelechy is open.</p>}
    {/Windows/.test(navigator.userAgent) && <p className="muted">To bring Entelechy to the front when it is minimised or behind other windows, <a href="/nexus-helper.cmd" download="nexus-helper.cmd">download the Windows helper</a> and double-click it once. It listens with Windows’ own offline speech. Ctrl+Alt+N also opens Nexus.</p>}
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
