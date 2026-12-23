/** Recording from the microphone, shared by piano takes and talks. It is asked for only when Dan presses Record, and let go as soon as he stops. */
import { useEffect, useRef, useState } from "react";

export interface Sound { blob: Blob; seconds: number }

export function useRecorder(maxMs: number, audio: MediaTrackConstraints | true, options: MediaRecorderOptions = {}) {
  const [state, setState] = useState<"ready" | "asking" | "recording">("ready");
  const [take, setTake] = useState<Sound | null>(null);
  const [problem, setProblem] = useState("");
  const [seconds, setSeconds] = useState(0);
  const live = useRef<(() => void) | null>(null);
  const shut = useRef(false);
  useEffect(() => { shut.current = false; return () => { shut.current = true; live.current?.(); }; }, []);

  async function start() {
    setProblem("");
    setState("asking");
    try {
      const sound = await navigator.mediaDevices.getUserMedia({ audio });
      const free = () => sound.getTracks().forEach((t) => t.stop());
      if (shut.current) return free();
      const recorder = new MediaRecorder(sound, options);
      const parts: Blob[] = [];
      const began = Date.now();
      // A phone that locks its screen stops recording, so it is kept awake where the browser allows it.
      const awake = navigator.wakeLock?.request("screen").catch(() => null);
      const tick = setInterval(() => { setSeconds(Math.floor((Date.now() - began) / 1000)); if (Date.now() - began > maxMs) stop(); }, 250);
      const stop = () => { clearInterval(tick); if (recorder.state !== "inactive") recorder.stop(); free(); void awake?.then((lock) => lock?.release()); live.current = null; };
      recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      recorder.onstop = () => { stop(); if (shut.current) return; setTake({ blob: new Blob(parts, { type: recorder.mimeType }), seconds: (Date.now() - began) / 1000 }); setState("ready"); };
      live.current = stop;
      setTake(null);
      setSeconds(0);
      recorder.start();
      setState("recording");
    } catch (err) {
      setState("ready");
      setProblem(err instanceof DOMException && err.name === "NotAllowedError" ? "The microphone is blocked. Allow it for this site in your browser’s settings, then try again." : "No microphone could be used on this device.");
    }
  }
  return { state, take, setTake, problem, setProblem, seconds, record: () => void start(), stop: () => live.current?.() };
}
