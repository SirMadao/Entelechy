import { useInterfaceSounds } from "./ui/InterfaceSounds";
import { Flight } from "./ui/Flight";
import { NexusSettings } from "./ui/NexusSettings";
import { lazy, Suspense } from "react";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { loadModule } from "./update";
import { Odyssey } from "./ui/Odyssey";
import { useEffect } from "react";
import { db, sync } from "./state";
import { Academy } from "./ui/Academy";
import { Chronos } from "./ui/Chronos";
import { Cockpit } from "./ui/Cockpit";
import { AttentionPanel } from "./ui/AttentionPanel";
import { DataPanel } from "./ui/DataPanel";
import { DevicesPanel } from "./ui/DevicesPanel";
import { HealthPanel } from "./ui/HealthPanel";
import { MotionPanel } from "./ui/MotionPanel";
import { watchAlerts } from "./alerts";
import { watchRounds } from "./ui/rounds";
import { Sanctuary } from "./ui/Sanctuary";
import { Loading, Shell, useRoute } from "./ui/Shell";
import { PairPanel, SyncFooter } from "./ui/SyncPanel";

const athlete = () => import("./ui/Athlete");
const Athlete = lazy(() => loadModule(athlete));
const athena = () => import("./ui/Athena");
const Athena = lazy(() => loadModule(athena));
const observatory = () => import("./ui/Observatory");
const Observatory = lazy(() => loadModule(observatory));
const skills = () => import("./ui/Skills");
const Skills = lazy(() => loadModule(skills));
/** Fetch these soon after opening, so they also open offline and after an update replaces their files. */
const PRELOAD_MS = 4000;

export function App() {
  const route = useRoute();
  const sounds = useInterfaceSounds();
  useEffect(watchAlerts, []);
  useEffect(watchRounds, []);
  useEffect(() => sync.start(), []);
  useEffect(() => {
    const timer = setTimeout(() => { for (const load of [athlete, observatory, athena, skills]) void load().catch(() => undefined); }, PRELOAD_MS);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    void navigator.storage?.persist?.();
    db.open().catch((err) => console.error("Could not open the device database", err));
  }, []);
  return (
    <Shell route={route} footer={<SyncFooter />}>
      <Flight cockpit={route==="cockpit"} />
      <ErrorBoundary key={route}>
      {route === "athlete" && <Suspense fallback={<Loading />}><Athlete /></Suspense>}
      {route === "athena" && <Suspense fallback={<Loading />}><Athena /></Suspense>}
      {route === "skills" && <Suspense fallback={<Loading />}><Skills /></Suspense>}
      {route === "sanctuary" && <Sanctuary />}
      {route === "device" && (
        <>
          <PairPanel />
          <AttentionPanel />
          <DevicesPanel />
          <HealthPanel />
          <NexusSettings />
          <MotionPanel />
          {sounds}
          <DataPanel />
        </>
      )}
      {route === "cockpit" && <Cockpit />}
      {route === "academy" && <Academy />}
      {route === "chronos" && <Chronos />}
      {route === "observatory" && <Suspense fallback={<Loading />}><Observatory /></Suspense>}
      </ErrorBoundary>
      <ErrorBoundary quiet={route !== "odyssey"}><Odyssey visible={route === "odyssey"} /></ErrorBoundary>
    </Shell>
  );
}
