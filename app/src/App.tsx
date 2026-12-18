import { Flight } from "./ui/Flight";
import { NexusSettings } from "./ui/NexusSettings";
import { lazy, Suspense } from "react";
import { Odyssey } from "./ui/Odyssey";
import { useEffect } from "react";
import { db, sync } from "./state";
import { Academy } from "./ui/Academy";
import { Chronos } from "./ui/Chronos";
import { Cockpit } from "./ui/Cockpit";
import { AttentionPanel } from "./ui/AttentionPanel";
import { DataPanel } from "./ui/DataPanel";
import { DevicesPanel } from "./ui/DevicesPanel";
import { MotionPanel } from "./ui/MotionPanel";
import { watchRounds } from "./ui/rounds";
import { Sanctuary } from "./ui/Sanctuary";
import { Shell, useRoute } from "./ui/Shell";
import { PairPanel, SyncFooter } from "./ui/SyncPanel";

const Athlete = lazy(() => import("./ui/Athlete"));

export function App() {
  const route = useRoute();
  useEffect(watchRounds, []);
  useEffect(() => sync.start(), []);
  useEffect(() => {
    void navigator.storage?.persist?.();
    db.open().catch((err) => console.error("Could not open the device database", err));
  }, []);
  return (
    <Shell route={route} footer={<SyncFooter />}>
      <Flight cockpit={route==="cockpit"} />
      {route === "athlete" && <Suspense fallback={<p>Loading Athlete…</p>}><Athlete /></Suspense>}
      <Odyssey visible={route === "odyssey"} />
      {route === "sanctuary" && <Sanctuary />}
      {route === "device" && (
        <>
          <PairPanel />
          <AttentionPanel />
          <DevicesPanel />
          <NexusSettings />
          <MotionPanel />
          <DataPanel />
        </>
      )}
      {route === "cockpit" && <Cockpit />}
      {route === "academy" && <Academy />}
      {route === "chronos" && <Chronos />}
    </Shell>
  );
}
