import { scene, type SceneStart, type Signal } from "./orbScene";

let renderer:ReturnType<typeof scene>;
self.onmessage=({data}:MessageEvent<SceneStart|Signal>)=>{
  if("surface" in data){
    renderer=scene(data.surface,data.glow,data.signal);
    // scene draws synchronously, then warms bloom on the next frame.
    requestAnimationFrame(()=>self.postMessage("painted"));
  }
  else renderer.update(data);
};
