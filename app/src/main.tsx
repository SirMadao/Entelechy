import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./motion";
import { App } from "./App";
import { keepUpToDate } from "./update";
import "@fontsource-variable/oxanium";
import "@fontsource-variable/inter";
import "./styles/tokens.css";
import "./styles/app.css";
import "./styles/motion.css";
import "./styles/deck.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  void navigator.serviceWorker.register("/sw.js");
  keepUpToDate();
}
