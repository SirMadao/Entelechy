export const motion = { quick: 160, enter: 320, stagger: 40, easing: "cubic-bezier(.2,.8,.2,1)" } as const;

export function monitorMotion(){
  const selector = ".panel, .shell > .top, .hud-sky, .nx-orb";
  const view = new IntersectionObserver(entries=>{
    // Pausing restyles everything inside, so a panel with nothing left to move is
    // left alone: on a long page several cross the edge in one flick.
    for(const {target,isIntersecting} of entries) target.toggleAttribute("data-sleep",
      !isIntersecting && target.getAnimations({subtree:true}).some(a=>a.playState!=="finished"));
  });
  function visit(node:Node, add:boolean){
    if(!(node instanceof HTMLElement)) return;
    const track=(el:Element)=>add ? view.observe(el) : view.unobserve(el);
    if(node.matches(selector)) track(node);
    if(node.childElementCount) node.querySelectorAll(selector).forEach(track);
  }
  const mutations=new MutationObserver(records=>{
    for(const record of records){
      record.removedNodes.forEach(n=>visit(n,false));
      record.addedNodes.forEach(n=>visit(n,true));
    }
  });
  const visibility=()=>document.documentElement.toggleAttribute("data-background",document.hidden);
  visibility();
  visit(document.body,true);
  mutations.observe(document.body,{subtree:true,childList:true});
  document.addEventListener("visibilitychange",visibility);
  return ()=>{
    mutations.disconnect();
    view.disconnect();
    document.removeEventListener("visibilitychange",visibility);
    document.querySelectorAll("[data-sleep]").forEach(el=>el.removeAttribute("data-sleep"));
  };
}

const SAMPLE_MS = 700;
const SLOW_FRAME_MS = 24;
let slowChanges = 0;

// Count elapsed time lost to stalls as well as sustained low frame rates.
// A single 200 ms freeze can disappear entirely in a median of 16 ms frames.
export function slowTransition(gaps: readonly number[]) {
  let elapsed = 0, lost = 0, slow = 0;
  for (const ms of gaps) {
    elapsed += ms;
    if (ms > SLOW_FRAME_MS) {
      slow++;
      lost += ms - SLOW_FRAME_MS;
    }
  }
  return elapsed >= SAMPLE_MS && (slow * 2 >= gaps.length || lost >= elapsed / 4);
}

/** Only two consecutive slow, foreground switches trigger the existing lite mode. */
export function watchFrames(){
  const root = document.documentElement;
  if ("lite" in root.dataset || document.hidden) return () => {};
  const gaps: number[] = [];
  const began = performance.now();
  let last = began, frame = 0;
  function stop() {
    cancelAnimationFrame(frame);
    document.removeEventListener("visibilitychange", stop);
  }
  function tick() {
    const now = performance.now();
    gaps.push(now - last);
    last = now;
    if (now - began < SAMPLE_MS) {
      frame = requestAnimationFrame(tick);
      return;
    }
    stop();
    slowChanges = slowTransition(gaps) ? slowChanges + 1 : 0;
    if (slowChanges >= 2) root.dataset.lite = "";
  }
  document.addEventListener("visibilitychange", stop);
  frame = requestAnimationFrame(tick);
  return stop;
}
