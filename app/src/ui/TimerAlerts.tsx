import { useSyncExternalStore } from "react";
import { alertSettings, onAlertSettings, setNotify, setSound } from "../alerts";
import "./TimerAlerts.css";

const NOTES = {
  on: "",
  off: "",
  blocked: "Notifications are blocked for Entelechy in this device’s settings.",
  unsupported: "On iPhone, add Entelechy to your Home Screen to get notifications.",
};

/** What happens when a planned session, round or break ends (D-075). */
export function TimerAlerts() {
  const { sound, notify } = useSyncExternalStore(onAlertSettings, alertSettings);
  return (
    <div className="timer-alerts" role="group" aria-label="When time is up">
      <span className="muted">When time is up</span>
      <button aria-pressed={sound} onClick={() => setSound(!sound)}>Sound</button>
      <button aria-pressed={notify === "on"} disabled={notify === "blocked" || notify === "unsupported"}
        onClick={() => void setNotify(notify !== "on")}>Notification</button>
      {NOTES[notify] && <small className="muted">{NOTES[notify]}</small>}
    </div>
  );
}
