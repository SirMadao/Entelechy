/**
 * The app frame from the V1 design: title, breadcrumb and module navigation,
 * which folds into a Modules menu on narrow screens. Routing is by URL hash
 * so the app works offline from one cached page.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

export type Route = "cockpit" | "academy" | "chronos" | "sanctuary" | "practice" | "device";

export const MODULES: { route: Route; label: string; icon: IconName }[] = [
  { route: "cockpit", label: "Cockpit", icon: "cockpit" },
  { route: "academy", label: "Academy", icon: "academy" },
  { route: "chronos", label: "Chronos", icon: "chronos" },
  { route: "sanctuary", label: "Sanctuary", icon: "sanctuary" },
  { route: "practice", label: "Practice", icon: "practice" },
];

const TITLES: Record<Route, string> = {
  cockpit: "Today", academy: "Academy", chronos: "Chronos", sanctuary: "Sanctuary", practice: "Practice", device: "Device and data",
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

function Links({ route, onPick }: { route: Route; onPick?: () => void }) {
  return (
    <>
      {MODULES.map((m) => (
        <a key={m.route} href={`#/${m.route}`} aria-current={m.route === route ? "page" : undefined} onClick={onPick}>
          <Icon name={m.icon} />
          {m.label}
        </a>
      ))}
    </>
  );
}

export function Shell({ route, children, footer }: { route: Route; children: ReactNode; footer: ReactNode }) {
  const menu = useRef<HTMLDialogElement>(null);
  const close = () => menu.current?.close();
  return (
    <main className="shell">
      <header className="top">
        <div>
          <div className="crumb">Entelechy　/　{CRUMBS[route]}</div>
          <h1>{TITLES[route]}</h1>
        </div>
        <nav className="modules" aria-label="Modules">
          <Links route={route} />
          <button className="cyan" onClick={() => menu.current?.showModal()} aria-haspopup="dialog">
            <Icon name="menu" />
            Modules
          </button>
        </nav>
      </header>
      {children}
      {footer}
      <dialog className="menu" ref={menu} aria-label="Modules">
        <button style={{ width: "100%" }} onClick={close}>Close</button>
        <Links route={route} onPick={close} />
        <a href="#/device" onClick={close}>Device and data</a>
      </dialog>
    </main>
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
