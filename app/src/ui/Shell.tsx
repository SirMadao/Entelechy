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
import { flushSync } from "react-dom";
import { reducedMotion, setMotion, useMotion } from "../motion";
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
    function followLink(e:MouseEvent){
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
    }
    document.addEventListener("click",followLink);
    document.addEventListener("auxclick",followLink);
    const root = document.documentElement;
    let shown = routeFromHash(location.hash), fallback: ReturnType<typeof setTimeout>;
    function show() {
      clearTimeout(fallback);
      const next = routeFromHash(location.hash);
      // A module opens at its top, not at the last one's scroll position.
      if (next !== shown) window.scrollTo({ top: 0, behavior: "instant" });
      shown = next;
      // Finish drawing the new module, and the doors over it, before lifting the black.
      try { flushSync(() => setRoute(shown)); } finally { delete root.dataset.switching; }
    }
    // Go black first: a busy module can take several frames to draw. The black's
    // animation starts once the black itself is on screen.
    const covered = (e: AnimationEvent) => { if (e.animationName === "module-cover") show(); };
    function on() {
      clearTimeout(fallback);
      if (routeFromHash(location.hash) === shown || document.hidden || reducedMotion() || location.hash.startsWith("#/nexus")) return show();
      root.dataset.switching = "true";
      fallback = setTimeout(show, 100); // nothing is drawn if the window was just hidden
    }
    document.addEventListener("animationstart", covered);
    window.addEventListener("hashchange", on);
    return () => {
      document.removeEventListener("click",followLink);
      document.removeEventListener("auxclick",followLink);
      window.removeEventListener("hashchange", on);
      document.removeEventListener("animationstart", covered);
      clearTimeout(fallback);
      delete root.dataset.switching;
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
      if (!previous.has(GROUP_OF[route])) return previous;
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
      if (!link) {
        lock.removeAttribute("data-on");
        return;
      }
      const { offsetHeight, offsetTop } = link;
      lock.style.height = `${offsetHeight}px`;
      lock.style.transform = `translateY(${offsetTop}px)`;
      lock.toggleAttribute("data-on", true);
    };
    // ResizeObserver delivers the initial measurement after layout and before
    // paint. Reading offsets during React's commit would force an extra layout.
    const size = new ResizeObserver(place);
    size.observe(nav);
    return () => size.disconnect();
  }, [route]);
  return <i className="nav-lock" ref={ref} aria-hidden="true" />;
}

/** On a phone the Modules button scrolls away with the header, so another one appears by the thumb. */
function MenuThumb({ onOpen }: { onOpen: () => void }) {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const seen = new IntersectionObserver(([header]) => setAway(!header!.isIntersecting));
    seen.observe(document.querySelector(".shell > .top")!);
    return () => seen.disconnect();
  }, []);
  return away ? <button className="menu-thumb" aria-label="Switch module" aria-haspopup="dialog" onClick={onOpen}><Icon name="menu" /></button> : null;
}

/** Says why nothing moves. Otherwise a switch pressed by accident looks like a fault. */
function MotionOff() {
  const { reduced } = useMotion();
  return reduced && <p className="motion-off">Animations are off<button onClick={() => setMotion("full")}>Turn on</button></p>;
}

export function Shell({ route, children, footer }: { route: Route; children: ReactNode; footer: ReactNode }) {
  const menu = useRef<HTMLDialogElement>(null);
  const close = () => menu.current?.close();
  const title = usePageTitle() ?? TITLES[route];
  return (
    <div className="frame" data-module={route}>
      <Atmosphere />
      <FrameCounter />
      <ModuleTransition name={CRUMBS[route]} icon={route} />
      <aside className="side-nav">
        <a className="brand" href="#/cockpit"><img src="/logo.svg" alt="" width="34" height="34" />Entelechy</a>
        <nav aria-label="Modules">
          <NavLock route={route} />
          <Groups route={route} />
        </nav>
        <a className="device-link" href="#/device" aria-current={route === "device" ? "page" : undefined}><Icon name="device" />Device and data</a>
        <MotionOff />
      </aside>
      <main className="shell" data-module={route}>
        <header className="top">
          <span className="scan-track" aria-hidden="true"><i key={route} className="top-scan" /></span>
          <div className="top-title">
            <div className="crumb">{GROUP_OF[route]}　/　{CRUMBS[route]}</div>
            <h1 key={route + title}><Icon name={route} />{title}</h1>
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
        <MenuThumb onOpen={() => menu.current?.showModal()} />
        <i className="status-cover" aria-hidden="true" />
        <dialog className="menu" ref={menu} aria-label="Modules">
          <div className="menu-heading"><strong>Modules</strong><button onClick={close}>Close <span aria-hidden="true">×</span></button></div>
          <Groups route={route} onPick={close} />
          <a href="#/device" aria-current={route === "device" ? "page" : undefined} onClick={close}><Icon name="device" />Device and data</a>
          <MotionOff />
        </dialog>
      </main>
    </div>
  );
}

/** Shared guidance for a section with no records. */
export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="empty-state">{children}</p>;
}

/** A single, still status for both code and data loading. */
export function Loading() {
  return (
    <section className="panel loading" aria-busy="true" aria-live="polite">
      <span className="cap cyan">Loading</span>
    </section>
  );
}

