import { useEffect, useRef, useState } from "react";
import { isBlank, type MapRow } from "../../../shared/src/academy/mapping";
import { draftMapping, languageLayerOn } from "../nexus/nexus";
import { db } from "../state";

export function MappingAssistant({subject,component,rows,apply}:{
  subject:string; component:string; rows:MapRow[]; apply:(rows:MapRow[])=>void;
}) {
  const [open,show]=useState(false);
  const [busy,setBusy]=useState(false);
  const [paper,setPaper]=useState("");
  const [file,setFile]=useState<File>();
  const [problems,setProblems]=useState<string[]>([]);
  const [ready,setReady]=useState(false);
  const latest=useRef(rows);
  latest.current=rows;
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
  async function draft(){
    if(busy||(!file&&!paper.trim())) return;
    if(rows.some(r=>!isBlank(r))&&!window.confirm("Replace the current grid with the new draft?"))return;
    setBusy(true);setProblems([]);
    try{
      if(!await languageLayerOn(db)){
        setProblems(["Turn on the language layer in Device and data to draft a mapping."]);
        return;
      }
      if(!mounted.current) return;
      const result=await draftMapping(subject,component,file?{pdf:file}:{text:paper.trim()});
      if(!mounted.current) return;
      if(latest.current!==rows){
        setProblems(["The grid changed while Nexus was drafting. Your edits have been kept."]);
        return;
      }
      if(result.error){setProblems([result.error]);return;}
      setProblems(result.problems);
      if(!result.rows.length){
        if(!result.problems.length)setProblems(["No question parts found. Try the question paper on its own."]);
        return;
      }
      apply(result.rows);
      setReady(true);show(false);setFile(undefined);setPaper("");
    }catch{setProblems(["Could not draft this paper. Try again or map it by hand."]);}
    finally{setBusy(false);}
  }
  return <section className="panel" aria-label="Nexus mapping">
    <button aria-expanded={open} onClick={()=>{setFile(undefined);show(!open);}} disabled={busy}>Draft mapping</button>
    {open && <div>
      <p>Send the question paper to Anthropic for a suggested mapping. Leave personal details out.</p>
      <label>Paper text<textarea rows={4} style={{display:"block",width:"100%"}} disabled={busy||!!file}
        value={paper} onChange={e=>setPaper(e.target.value)}/></label>
      <label>Or choose a PDF<input key={file?"picked":"empty"} type="file" style={{display:"block",maxWidth:"100%"}} disabled={busy||!!paper.trim()}
        accept=".pdf,application/pdf" onChange={e=>setFile(e.target.files?.[0])}/></label>
      {file && <button disabled={busy} onClick={()=>setFile(undefined)}>Remove {file.name}</button>}
      <button className="primary" disabled={busy||(!file&&!paper.trim())} onClick={draft}>{busy?"Drafting…":"Send to Nexus"}</button>
    </div>}
    <div role="status">{ready && <p className="cyan">Check every row before saving.</p>}
      {problems.map((s,i)=><p key={i} className="muted">{s}</p>)}
    </div>
  </section>;
}
