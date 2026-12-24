import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./ui/graphics";
import "./motion";
import { App } from "./App";
import { keepUpToDate } from "./update";
import "@fontsource-variable/orbitron";
import "@fontsource-variable/inter";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/600.css";
import "./styles/tokens.css";
import "./styles/app.css";
import "./styles/motion.css";
import "./styles/machine.css";
import "./styles/controls.css";
import "./styles/graphics.css";
import "./styles/phone.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  void navigator.serviceWorker.register("/sw.js");
  keepUpToDate();
}
