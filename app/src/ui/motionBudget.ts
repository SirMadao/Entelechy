export const motion = { quick: 160, enter: 320, stagger: 40, easing: "cubic-bezier(.2,.8,.2,1)" } as const;

export function monitorMotion(){
  const selector = ".panel, .shell > .top, .module-transition, .hud-sky, .nx-orb";
  const view = new IntersectionObserver(entries=>{
    for(const entry of entries) entry.target.toggleAttribute("data-sleep", !entry.isIntersecting);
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
