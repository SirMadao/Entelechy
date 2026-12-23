import "./Aether.css";
import { FrameCounter } from "./FrameCounter";
import { Atmosphere } from "./HudEffects";
import { Nexus } from "./Nexus";
import { NexusBriefing } from "./NexusBriefing";
import "./Navigation.css";
/**
 * The app frame from the V1 design: title, breadcrumb and module navigation,
 * which folds into a Modules menu on narrow screens. Routing is by URL hash
 * so the app works offline from one cached page.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ModuleTransition } from "./ModuleTransition";
import { usePageTitle } from "./pageTitle";
import { Icon, type IconName } from "./Icon";

export type Route = "cockpit" | "academy" | "chronos" | "sanctuary" | "device" | "odyssey" | "athlete" | "observatory" | "athena" | "skills";

export const MODULES: { route: Route; label: string; icon: IconName }[] = [
  { route: "cockpit", label: "Cockpit", icon: "cockpit" },
  { route: "chronos", label: "Chronos", icon: "chronos" },
  { route: "sanctuary", label: "Sanctuary", icon: "sanctuary" },
  { route: "academy", label: "Academy", icon: "academy" },
  { route: "athena", label: "Athena", icon: "athena" },
  { route: "odyssey", label: "Odyssey", icon: "odyssey" },
  { route: "athlete", label: "Athlete", icon: "athlete" },
  { route: "skills", label: "Skills", icon: "skills" },
  { route: "observatory", label: "Observatory", icon: "observatory" },
];

/** Sidebar sections, as in Euly. */
const GROUPS: { name: string; routes: Route[] }[] = [
  { name: "Command", routes: ["cockpit", "chronos", "sanctuary"] },
  { name: "Knowledge", routes: ["academy", "athena"] },
  { name: "Development", routes: ["odyssey", "athlete", "skills"] },
  { name: "Intelligence", routes: ["observatory"] },
];
const GROUP_OF: Record<Route, string> = { cockpit: "Command", chronos: "Command", sanctuary: "Command", academy: "Knowledge", odyssey: "Development", athlete: "Development", skills: "Development", observatory: "Intelligence", athena: "Knowledge", device: "System" };

const TITLES: Record<Route, string> = {
  cockpit: "Today", academy: "Academy", chronos: "Chronos", sanctuary: "Sanctuary", odyssey: "Odyssey", athlete: "Athlete", skills: "Skills", observatory: "Observatory", athena: "Athena", device: "Device and data",
};
const CRUMBS: Record<Route, string> = { ...TITLES, cockpit: "Cockpit" };

export function routeFromHash(hash: string): Route {
  const r = hash.replace(/^#\/?/, "").split("?")[0]!;
  if (r === "practice") return "sanctuary";
  if (r === "review") return "observatory"; // the weekly review's first address
  return (Object.keys(TITLES) as Route[]).includes(r as Route) ? (r as Route) : "cockpit";
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => routeFromHash(location.hash));
  useEffect(() => {
    // Cover the old page immediately, before hashchange mounts the new module.
    let guard: ReturnType<typeof setTimeout>;
    function cover(e:MouseEvent){
      if(e.defaultPrevented)return;
      const a=e.target instanceof Element && e.target.closest<HTMLAnchorElement>('a[href^="#"]');
      if(!a || a.target || a.hasAttribute("download"))return;
      // In the installed app, Ctrl/Shift/middle-click on a link opens a second
      // Entelechy window. A held or stuck modifier key (the Nexus helper
      // presses Ctrl+Alt) then made every click open one, so in-app links
      // always move this window instead.
      if(e.button!==0 || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey){
        if(e.button>1)return;
        e.preventDefault();
        location.hash=a.hash;
      }
      if(!a.hash.startsWith("#/") || a.hash.startsWith("#/nexus") || routeFromHash(a.hash)===routeFromHash(location.hash))return;
      document.documentElement.dataset.switching="true";
      clearTimeout(guard);
      guard=setTimeout(()=>{delete document.documentElement.dataset.switching;},600);
    }
    document.addEventListener("click",cover);
    document.addEventListener("auxclick",cover);
    const on = () => setRoute(routeFromHash(location.hash));
    window.addEventListener("hashchange", on);
    return () => {
      document.removeEventListener("click",cover);
      document.removeEventListener("auxclick",cover);
      window.removeEventListener("hashchange", on);
      clearTimeout(guard);
      delete document.documentElement.dataset.switching;
    };
  }, []);
  useEffect(() => {
    document.title = `Entelechy · ${CRUMBS[route]}`;
  }, [route]);
  return route;
}

function Groups({ route, onPick }: { route: Route; onPick?: () => void }) {
  const [closed, setClosed] = useState<Set<string>>(new Set());
  useEffect(() => {
    setClosed(previous => {
      const next = new Set(previous);
      next.delete(GROUP_OF[route]);
      return next;
    });
  }, [route]);
  const toggle = (g: string) => setClosed((c) => { const n = new Set(c); if (n.has(g)) n.delete(g); else n.add(g); return n; });
  return (
    <>
      {GROUPS.map((g) => {
        const open = !closed.has(g.name);
        return (
          <div key={g.name} className="group">
            <button className="group-head" aria-expanded={open} onClick={() => toggle(g.name)}>{g.name}<span aria-hidden="true">{open ? "⌄" : "›"}</span></button>
            {open && g.routes.map((r) => {
              const m = MODULES.find((x) => x.route === r)!;
              return (
                <a key={r} href={`#/${r}`} aria-current={r === route ? "page" : undefined} onClick={onPick}>
                  <Icon name={m.icon} />{m.label}
                </a>
              );
            })}
          </div>
        );
      })}
    </>
  );
}

/** Corner brackets that glide to the open module's link. */
function NavLock({ route }: { route: Route }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const lock = ref.current!, nav = lock.parentElement!;
    const place = () => {
      const link = nav.querySelector<HTMLElement>("a[aria-current]");
      lock.toggleAttribute("data-on", !!link);
      if (!link) return;
      lock.style.height = `${link.offsetHeight}px`;
      lock.style.transform = `translateY(${link.offsetTop}px)`;
    };
    place();
    // Opening or closing a group moves the links.
    const size = new ResizeObserver(place);
    size.observe(nav);
    return () => size.disconnect();
  }, [route]);
  return <i className="nav-lock" ref={ref} aria-hidden="true" />;
}

export function Shell({ route, children, footer }: { route: Route; children: ReactNode; footer: ReactNode }) {
  const menu = useRef<HTMLDialogElement>(null);
  const close = () => menu.current?.close();
  const title = usePageTitle() ?? TITLES[route];
  return (
    <div className="frame">
      <Atmosphere />
      <FrameCounter />
      <ModuleTransition name={CRUMBS[route]} icon={MODULES.find(m=>m.route===route)?.icon} />
      <aside className="side-nav">
        <a className="brand" href="#/cockpit"><img src="/logo.svg" alt="" width="34" height="34" />Entelechy</a>
        <nav aria-label="Modules">
          <NavLock route={route} />
          <Groups route={route} />
        </nav>
        <a className="device-link" href="#/device" aria-current={route === "device" ? "page" : undefined}>Device and data</a>
      </aside>
      <main className="shell">
        <header className="top">
          <i key={route} className="top-scan" aria-hidden="true" />
          <div>
            <div className="crumb">{GROUP_OF[route]}　/　{CRUMBS[route]}</div>
            <h1 key={route + title}>{title}</h1>
          </div>
          <div className="top-tools">
            <Nexus />
            <NexusBriefing />
            <button aria-label="Modules" className="cyan menu-button" onClick={() => menu.current?.showModal()} aria-haspopup="dialog">
              <Icon name="menu" />
              Modules
            </button>
          </div>
        </header>
        {children}
        {footer}
        <dialog className="menu" ref={menu} aria-label="Modules">
          <button className="full-field" onClick={close}>Close</button>
          <Groups route={route} onPick={close} />
          <a href="#/device" aria-current={route === "device" ? "page" : undefined} onClick={close}>Device and data</a>
        </dialog>
      </main>
    </div>
  );
}

/** Shown for the moment a screen is reading this device's data. */
export function Loading() {
  return (
    <section className="panel loading" aria-busy="true" aria-live="polite">
      <span className="cap cyan live">● Loading</span>
    </section>
  );
}

