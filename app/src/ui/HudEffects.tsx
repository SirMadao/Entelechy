import { monitorMotion } from "./motionBudget";
import { useEffect } from "react";
import "./HudEffects.css";
export function Count({ value }: { value: number }) {
  return <span className="hud-number">{value.toLocaleString("en-GB")}</span>;
}

export function Atmosphere(){
  useEffect(monitorMotion, []);
  return <div className="hud-sky" aria-hidden="true"/>;
}
