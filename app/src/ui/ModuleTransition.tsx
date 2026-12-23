import { useLayoutEffect, useRef } from "react";
import "./ModuleTransition.css";
import { reducedMotion } from "../motion";
import { motion, watchFrames } from "./motionBudget";

/** The keyed heading and ruler provide the transition without covering the destination. */
export function ModuleTransition({ name }: { name: string }) {
  const previous = useRef(name);
  useLayoutEffect(() => {
    if (previous.current === name) return;
    previous.current = name;
    if (location.hash.startsWith("#/nexus") || reducedMotion()) return;
    const root = document.documentElement;
    root.dataset.arriving = "true";
    const clear = () => { delete root.dataset.arriving; };
    const timer = setTimeout(clear, motion.enter);
    const stop = watchFrames();
    return () => {
      stop();
      clearTimeout(timer);
      clear();
    };
  }, [name]);
  return null;
}
