import type { NexusSource } from "../nexus/nexus";

export function spending({ spentPence, capPence }: { spentPence:number; capPence:number }) {
  return "£"+(spentPence/100).toFixed(2)+" of £"+capPence/100+" this month";
}

export function Source({ source:s }: { source:NexusSource }) {
  return <small className="muted">{s.where==="device" ? "On this device" :
    ["Sent to "+s.provider, s.model, Number(s.costPence.toFixed(3))+"p", spending(s)].join(" · ")}</small>;
}
