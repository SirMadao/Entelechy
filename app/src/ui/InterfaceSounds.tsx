import { useEffect, useState } from "react";

const key = "entelechy.interface-sounds";
function enabled() {
  try { return localStorage.getItem(key) === "on"; }
  catch { return false; }
}

const cues = {
  press: [620],
  open: [440, 660],
  complete: [523, 659, 784],
} as const;
let player: AudioContext | undefined;
let resting = 0;

function play(cue: keyof typeof cues) {
  if (document.hidden || !window.AudioContext) return;
  try {
    const ctx = player ??= new AudioContext();
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
    clearTimeout(resting);
    const length = cue === "press" ? .042 : .13;
    const start = ctx.currentTime;
    cues[cue].forEach((pitch, i) => {
      const at = start + i * .067;
      const tone = ctx.createOscillator(), gain = ctx.createGain();
      tone.frequency.setValueAtTime(pitch, at);
      tone.frequency.exponentialRampToValueAtTime(pitch * (cue === "press" ? .56 : 1.01), at + length);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(.04, at + .005);
      gain.gain.exponentialRampToValueAtTime(.0001, at + length);
      tone.connect(gain).connect(ctx.destination);
      tone.start(at);
      tone.stop(at + length);
    });
    resting = window.setTimeout(() => void ctx.suspend().catch(() => {}), 600);
  } catch { /* Audio can be unavailable in an installed or embedded browser. */ }
}

// Only an already unlocked player can announce an earned reward.
export function playReward() {
  if (player) play("complete");
}

/** Register no listeners and create no player until this device opts in. */
export function useInterfaceSounds() {
  const [on, setOn] = useState(enabled);
  useEffect(() => {
    if (!on) return;
    function click(event: MouseEvent) {
      if (!event.isTrusted || !(event.target instanceof Element)) return;
      const el = event.target.closest("button, a[href], input[type=checkbox], input[type=radio]");
      if (!el || el.closest("[data-sound-settings], .nx, .nx-launch, :disabled, [aria-disabled=true]")) return;
      play(el.matches(".side-nav a, .menu a, .menu-button, .od-open") ? "open" : "press");
    }
    document.addEventListener("click", click, true);
    return () => {
      document.removeEventListener("click", click, true);
      clearTimeout(resting);
      void player?.close().catch(() => {});
      player = undefined;
    };
  }, [on]);
  return <section className="panel" data-sound-settings="" aria-label="Interface sounds">
    <h2>Interface sounds</h2>
    <label className="row">
      <input type="checkbox" role="switch" checked={on} disabled={!window.AudioContext}
        onChange={event => {
          const next = event.target.checked;
          try { localStorage.setItem(key, next ? "on" : "off"); } catch { /* Session only. */ }
          setOn(next);
          if (next) play("open");
        }}/>
      Play interface sounds
    </label>
    <p className="muted">Quiet clicks, module tones and XP chimes on this device. Timer alarms and Nexus speech have separate controls.</p>
    <button type="button" disabled={!on} onClick={() => play("complete")}>Preview XP chime</button>
  </section>;
}
