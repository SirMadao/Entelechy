/**
 * The app frame from the V1 design: title, breadcrumb and module navigation,
 * which folds into a Modules menu on narrow screens. Routing is by URL hash
 * so the app works offline from one cached page.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

export type Route = "cockpit" | "academy" | "chronos" | "sanctuary" | "practice" | "device" | "odyssey";

export const MODULES: { route: Route; label: string; icon: IconName }[] = [
  { route: "cockpit", label: "Cockpit", icon: "cockpit" },
  { route: "chronos", label: "Chronos", icon: "chronos" },
  { route: "sanctuary", label: "Sanctuary", icon: "sanctuary" },
  { route: "academy", label: "Academy", icon: "academy" },
  { route: "odyssey", label: "Odyssey", icon: "odyssey" },
  { route: "practice", label: "Practice", icon: "practice" },
];

/** Sidebar sections, as in Euly. */
const GROUPS: { name: string; routes: Route[] }[] = [
  { name: "Command", routes: ["cockpit", "chronos", "sanctuary"] },
  { name: "Knowledge", routes: ["academy"] },
  { name: "Development", routes: ["odyssey", "practice"] },
];
const GROUP_OF: Record<Route, string> = { cockpit: "Command", chronos: "Command", sanctuary: "Command", academy: "Knowledge", odyssey: "Development", practice: "Development", device: "System" };

const TITLES: Record<Route, string> = {
  cockpit: "Today", academy: "Academy", chronos: "Chronos", sanctuary: "Sanctuary", odyssey: "Odyssey", practice: "Practice", device: "Device and data",
};
const CRUMBS: Record<Route, string> = { ...TITLES, cockpit: "Cockpit" };

export function routeFromHash(hash: string): Route {
  const r = hash.replace(/^#\/?/, "").split("?")[0]!;
  return (Object.keys(TITLES) as Route[]).includes(r as Route) ? (r as Route) : "cockpit";
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => routeFromHash(location.hash));
  useEffect(() => {
    const on = () => setRoute(routeFromHash(location.hash));
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  useEffect(() => {
    document.title = `Entelechy · ${CRUMBS[route]}`;
  }, [route]);
  return route;
}

const MOTION_KEY = "entelechy.pauseMotion";

function Groups({ route, onPick }: { route: Route; onPick?: () => void }) {
  const [closed, setClosed] = useState<Set<string>>(new Set());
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

function PauseMotion() {
  const [paused, setPaused] = useState(() => localStorage.getItem(MOTION_KEY) === "1");
  useEffect(() => {
    document.documentElement.dataset.motion = paused ? "paused" : "on";
    localStorage.setItem(MOTION_KEY, paused ? "1" : "0");
  }, [paused]);
  return (
    <label className="pause-motion">
      <input type="checkbox" checked={paused} onChange={(e) => setPaused(e.target.checked)} />Pause motion
    </label>
  );
}

export function Shell({ route, children, footer }: { route: Route; children: ReactNode; footer: ReactNode }) {
  const menu = useRef<HTMLDialogElement>(null);
  const close = () => menu.current?.close();
  return (
    <div className="frame">
      <aside className="side-nav">
        <a className="brand" href="#/cockpit"><img src="/logo.svg" alt="" width="34" height="34" />Entelechy</a>
        <nav aria-label="Modules">
          <Groups route={route} />
        </nav>
        <a className="device-link" href="#/device" aria-current={route === "device" ? "page" : undefined}>Device and data</a>
      </aside>
      <main className="shell">
        <header className="top">
          <div>
            <div className="crumb">{GROUP_OF[route]}　/　{CRUMBS[route]}</div>
            <h1>{TITLES[route]}</h1>
          </div>
          <div className="top-tools">
            <PauseMotion />
            <button className="cyan menu-button" onClick={() => menu.current?.showModal()} aria-haspopup="dialog">
              <Icon name="menu" />
              Modules
            </button>
          </div>
        </header>
        {children}
        {footer}
        <dialog className="menu" ref={menu} aria-label="Modules">
          <button style={{ width: "100%" }} onClick={close}>Close</button>
          <Groups route={route} onPick={close} />
          <a href="#/device" onClick={close}>Device and data</a>
        </dialog>
      </main>
    </div>
  );
}

/** Modules not built yet. */
/** Shown for the moment a screen is reading this device's data. */
export function Loading() {
  return (
    <section className="panel loading" aria-busy="true" aria-live="polite">
      <span className="cap cyan live">● Loading</span>
    </section>
  );
}

export function NotYet({ name }: { name: string }) {
  return (
    <section className="panel">
      <h2>{name}</h2>
      <p className="muted">Being built. Its design is in the V1 handoff (design/v1/).</p>
    </section>
  );
}
