import { presets, setGraphics, useGraphics } from "./graphics";
import { setMotion, useMotion } from "../motion";
import { setFrameCounter, useFrameCounterSetting } from "./FrameCounter";

/** Lets this device keep animations running when the system asks for reduced motion. */
export function MotionPanel() {
  const { choice, system } = useMotion();
  const graphics = useGraphics();
  const fps = useFrameCounterSetting();
  return <section className="panel" aria-label="Motion settings">
    <h2>Motion</h2>
    <fieldset className="graphics">
      <legend>Graphics on this device</legend>
      {presets.map(mode => <label key={mode}>
        <input type="radio" name="graphics" aria-label={mode} checked={mode === graphics} onChange={() => setGraphics(mode)} />
        <strong>{mode}</strong>
        <small>{mode === "Performance" ? "Shorter transitions and fewer moving parts" :
          mode === "Balanced" ? "Full instruments with automatic slowdown protection" :
          "Extra light and detail on module changes"}</small>
      </label>)}
    </fieldset>
    <label className="row"><input type="checkbox" role="switch" checked={choice==="reduced"}
      onChange={e=>setMotion(e.target.checked?"reduced":"full")}/>Reduce Motion</label>
    <label className="row"><input type="checkbox" role="switch" checked={choice === "system"}
      onChange={(e) => setMotion(e.target.checked ? "system" : "full")}/>Follow system Reduce Motion</label>
    <p className="muted">
      {choice === "reduced" ? "Animations are paused on this device." : choice === "full"
        ? "Off. Your graphics preset controls the effects."
        : system
          ? "On: your system asks for reduced motion, so animations are stopped."
          : "On: animations stop whenever your system asks for reduced motion."}
    </p>
    <label className="row"><input type="checkbox" role="switch" checked={fps}
      onChange={(e) => setFrameCounter(e.target.checked)}/>Show frame rate</label>
    <p className="muted">The counter shows frames per second and the slowest frame in the last five seconds. “Blocked” counts long tasks reported by the browser. It cannot identify the cause of a stutter.</p>
  </section>;
}
