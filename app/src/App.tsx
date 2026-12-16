import { useEffect } from "react";
import { db, sync } from "./state";
import { DataPanel } from "./ui/DataPanel";
import { SyncPanel } from "./ui/SyncPanel";
import { Timer } from "./ui/Timer";

/** Foundation shell: a bare timer and sync. Designed screens come with the 1.0 data model (D-048). */
export function App() {
  useEffect(() => sync.start(), []);
  useEffect(() => {
    void navigator.storage?.persist?.();
    db.open().catch((err) => console.error("Could not open the device database", err));
  }, []);
  return (
    <main>
      <header>
        <h1>ENTELECHY</h1>
      </header>
      <Timer />
      <DataPanel />
      <SyncPanel />
    </main>
  );
}
