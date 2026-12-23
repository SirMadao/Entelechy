import { motion as timing } from "./motionBudget";
const row=".od-task,.od-line,.ath-item,.focus-row,.exercise-link,.practice-line,.topic-list li,.block:not(.gcal)";
const tab="button[aria-pressed],button[role=tab],button[role=radio],.odyssey nav a,.library-tabs a";
function play(el:Element,frames:Keyframe[],duration:number){
  return el.animate(frames,{duration,easing:timing.easing,fill:"backwards"});
}

export function stageMotion(){
  const active=new Set<Animation>();
  function track(a:Animation){
    active.add(a);
    a.oncancel=a.onfinish=()=>active.delete(a);
  }
  function trackEffect(animation: Animation, effect: HTMLElement) {
    active.add(animation);
    animation.oncancel = animation.onfinish = () => {
      active.delete(animation);
      effect.remove();
    };
  }
  function flash(el:Element){
    const box=el.getBoundingClientRect();
    if(!box.width || box.bottom<0 || box.top>innerHeight)return;
    const light=document.createElement("i");
    light.className="sync-light";
    Object.assign(light.style,{left:box.x+"px",top:box.y+"px",width:box.width+"px",height:box.height+"px"});
    document.body.append(light);
    const a=play(light,[{opacity:0,transform:"scaleX(.15)"},{opacity:1,offset:.35},{opacity:0,transform:"scaleX(1)"}],timing.enter);
    trackEffect(a, light);
  }
  function reward(){
    const bar=document.querySelector(".od-identity .od-meter,.cockpit .segments");
    if(!bar)return;
    const rect=bar.getBoundingClientRect();
    if(!rect.width || rect.bottom<0 || rect.top>innerHeight)return;
    const count = document.documentElement.matches("[data-lite],[data-graphics=Performance]") ? 4 : 12;
    for(let i=0;i<count;i++){
      const spark=document.createElement("i");
      spark.className="xp-spark";
      spark.style.left=rect.x+rect.width*(i+1)/(count+1)+"px";
      spark.style.top=rect.y+"px";
      document.body.append(spark);
      const a=play(spark,[{opacity:0,transform:"translateY(52px)"},{opacity:1,offset:.3},{opacity:0,transform:"translateY(0)"}],timing.enter);
      trackEffect(a, spark);
    }
  }
  let candidate:{el:Element;box:DOMRect}|undefined;
  function click(e:MouseEvent){
    const el=e.target;
    if(!(el instanceof Element))return;
    const target=el.closest(row);
    candidate=target?{el:target,box:target.getBoundingClientRect()}:undefined;
    if(el.matches('[role=switch]'))flash(el);
    const next=el.closest(tab);
    if(!next || !next.parentElement || next.matches(":disabled,[aria-disabled=true]"))return;
    const prior=next.parentElement.querySelector('[aria-pressed=true],[aria-selected=true],[aria-current=page],[role=radio][aria-checked=true]');
    if(!prior || prior===next)return;
    const a=prior.getBoundingClientRect(), b=next.getBoundingClientRect();
    const line=document.createElement("i");
    line.className="tab-trail";
    Object.assign(line.style,{left:b.x+"px",top:b.bottom-2+"px",width:b.width+"px"});
    document.body.append(line);
    const anim=play(line,[{transform:`translate(${a.x-b.x}px,${a.bottom-b.bottom}px)`},{transform:"translate(0)",opacity:0}],timing.enter);
    trackEffect(anim, line);
  }
  function register(el:Element){
    if(el.matches(".hud-gain"))reward();
    if(el.matches(".new-record"))flash(el);
    if(el.matches(".od-stat") && el.textContent?.includes("Complete"))flash(el);
  }
  const changes=new MutationObserver(records=>{

    if(candidate && !candidate.el.isConnected){
      const {el,box}=candidate;
      candidate=undefined;
      if(box.width && !location.hash.includes("nexus") && !document.documentElement.dataset.arriving){
        const ghost=document.createElement("div");
        ghost.className="exit-row";
        ghost.textContent=el.textContent;
        ghost.setAttribute("aria-hidden","true");
        Object.assign(ghost.style,{left:box.x+"px",top:box.y+"px",width:box.width+"px",height:box.height+"px"});
        document.body.append(ghost);
        const fade=play(ghost,[{opacity:.8,transform:"scaleY(1)"},{opacity:0,transform:"scaleY(0)"}],timing.quick);
        trackEffect(fade, ghost);
      }
    }
    for(const rec of records){
      for(const node of rec.addedNodes)if(node instanceof HTMLElement)register(node);
      const stat=rec.target instanceof Element?rec.target:rec.target.parentElement;
      if(stat?.matches(".od-stat") && stat.textContent?.includes("Complete")){
        flash(stat);
        track(play(stat,[{transform:"scale(1.5)",opacity:0},{transform:"scale(1)",opacity:1}],timing.enter));
      }
    }
  });
  const root=document.querySelector(".frame")??document.body;
  register(root);
  changes.observe(root,{childList:true,subtree:true,characterData:true});
  document.addEventListener("click",click,true);
  return ()=>{
    changes.disconnect();

    active.forEach(a=>a.cancel());
    document.removeEventListener("click",click,true);
  };
}
