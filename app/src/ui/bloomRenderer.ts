import { scene, type SceneStart, type Signal } from "./orbScene";

let renderer:ReturnType<typeof scene>;
self.onmessage=({data}:MessageEvent<SceneStart|Signal>)=>{
  if("surface" in data) renderer=scene(data.surface,data.glow,data.signal);
  else renderer.update(data);
};
