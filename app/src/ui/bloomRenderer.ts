import { scene, type SceneStart, type Signal } from "./orbScene";

let renderer:ReturnType<typeof scene>;
self.onmessage=({data}:MessageEvent<SceneStart|Signal>)=>{
  if("surface" in data){
    renderer=scene(data.surface,data.glow,data.signal,()=>self.postMessage("lost"));
    // scene draws synchronously, then compiles bloom on the next frame.
    requestAnimationFrame(()=>requestAnimationFrame(()=>self.postMessage("painted")));
  }
  else renderer.update(data);
};
