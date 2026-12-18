import { bloom } from "./NexusBloom";

let effect:ReturnType<typeof bloom>;
self.onmessage=({data}:MessageEvent<OffscreenCanvas | [number,number,number]>)=>{
  if(Array.isArray(data))effect?.paint(...data);
  else effect=bloom(data);
  self.postMessage("ready");
};
