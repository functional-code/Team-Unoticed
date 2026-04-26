import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Mic, PenSquare, Settings2 } from "lucide-react";
import ComposeView from "./ComposeView";
import ContextBar from "./ContextBar";
import Mascot from "./Mascot";
import NudgeCard from "./NudgeCard";
import SettingsView from "./SettingsView";
import useAppStore from "../stores/app.store";
import useNudgeStore from "../stores/nudge.store";
import useSettingsStore from "../stores/settings.store";
import useVoiceStore from "../stores/voice.store";

function formatTime(isoValue) {
  if (!isoValue) {
    return "--";
  }
  const date = new Date(isoValue);
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function PatternPreview() {
  const [pattern, setPattern] = useState(null);

  useEffect(() => {
    let active = true;
    window.aria.api
      .get("/api/patterns/rhythm")
      .then((data) => {
        if (active) {
          setPattern(data);
        }
      })
      .catch(() => {
        if (active) {
          setPattern(null);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const weights = pattern?.rhythm?.[String(new Date().getDay() - 1 < 0 ? 6 : new Date().getDay() - 1)] || {};
  const slots = Object.entries(weights).slice(0, 6);

  return (
    <section className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-raised)] p-4">
      <div className="flex items-center justify-between">
        <span className="section-title">Patterns</span>
        <span className="meta-label">{pattern?.stats?.days_of_data || 0} days</span>
      </div>
      <div className="mt-3 flex items-end gap-2">
        {slots.length
          ? slots.map(([hour, weight]) => (
              <div key={hour} className="flex flex-1 flex-col items-center gap-2">
                <div className="flex h-12 w-full items-end rounded-[5px] bg-[var(--bg-base)] px-[3px] py-[3px]">
                  <div
                    className="w-full rounded-[3px] bg-[var(--blue)]"
                    style={{ height: `${Math.max(8, Number(weight || 0) * 100)}%` }}
                  />
                </div>
                <span className="font-mono text-[10px] text-[var(--text-3)]">{hour}</span>
              </div>
            ))
          : <div className="text-[12px] text-[var(--text-2)]">ARIA is still calibrating your rhythm.</div>}
      </div>
    </section>
  );
}

function MainPanel() {
  const pending = useNudgeStore((state) => state.pending);
  const isLoading = useNudgeStore((state) => state.isLoading);
  const connectors = useSettingsStore((state) => state.connectors);
  const startVoice = useVoiceStore((state) => state.start);
  const stopVoice = useVoiceStore((state) => state.stop);
  const state = useVoiceStore((voice) => voice.state);
  const goToCompose = useAppStore((store) => store.goToCompose);
  const goToSettings = useAppStore((store) => store.goToSettings);
  const [calendar, setCalendar] = useState([]);

  useEffect(() => {
    let active = true;
    window.aria.api
      .get("/api/calendar/lookahead?hours=6")
      .then((data) => {
        if (active) {
          setCalendar(Array.isArray(data.events) ? data.events : []);
        }
      })
      .catch(() => {
        if (active) {
          setCalendar([]);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <ContextBar />

      <div className="grid grid-cols-3 gap-2">
        <button className="tool-button" onClick={() => goToCompose("free", {})}>
          <PenSquare size={14} />
          <span>Compose</span>
        </button>
        <button
          className="tool-button"
          onClick={state === "listening" ? stopVoice : startVoice}
          disabled={state === "processing"}
        >
          <Mic size={14} />
          <span>{state === "listening" ? "Listening" : state === "processing" ? "Processing" : "Voice"}</span>
        </button>
        <button className="tool-button" onClick={goToSettings}>
          <Settings2 size={14} />
          <span>Settings</span>
        </button>
      </div>

      <section className="panel-section">
        <div className="panel-section-header">
          <span className="section-title">Pending nudges</span>
          <span className="meta-label">{isLoading ? "Refreshing" : `${pending.length} active`}</span>
        </div>
        <div className="mt-3 flex flex-col gap-3">
          <AnimatePresence mode="popLayout">
            {pending.length ? (
              pending.map((nudge) => <NudgeCard key={nudge.id} nudge={nudge} />)
            ) : (
              <div className="empty-state">
                <div className="text-[13px] text-[var(--text-1)]">All clear.</div>
                <div className="mt-1 text-[12px] text-[var(--text-2)]">ARIA is staying quiet until something deserves attention.</div>
              </div>
            )}
          </AnimatePresence>
        </div>
      </section>

      <section className="panel-section">
        <div className="panel-section-header">
          <span className="section-title">Coming up</span>
          <span className="meta-label">{calendar.length} items</span>
        </div>
        <div className="mt-3 flex flex-col gap-2">
          {calendar.length ? (
            calendar.slice(0, 4).map((event) => (
              <div key={event.id || `${event.title}-${event.start_time || event.start_ts}`} className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-raised)] p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-[12px] font-medium text-[var(--text-1)]">{event.title || "Untitled event"}</div>
                  <div className="font-mono text-[10px] text-[var(--text-2)]">{formatTime(event.start_time || event.start_ts * 1000)}</div>
                </div>
                <div className="mt-1 text-[11px] text-[var(--text-2)]">
                  {event.type || "event"} · {event.attendees_count || 0} attendees
                </div>
              </div>
            ))
          ) : (
            <div className="empty-state">No events in the next six hours.</div>
          )}
        </div>
      </section>

      <PatternPreview />

      <section className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-raised)] p-4">
        <div className="panel-section-header">
          <span className="section-title">Connectors</span>
          <span className="meta-label">{connectors.length || 1} sources</span>
        </div>
        <div className="mt-3 flex flex-col gap-2">
          {(connectors.length ? connectors : [{ connector: "backend", status: "ok" }]).map((connector) => (
            <div key={connector.connector} className="flex items-center justify-between rounded-[5px] border border-[var(--border)] bg-[var(--bg-base)] px-3 py-2">
              <span className="text-[12px] text-[var(--text-1)]">{connector.connector}</span>
              <span className={`status-pill status-${connector.status || "ok"}`}>{connector.status || "ok"}</span>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

export default function SidePanel() {
  const collapse = useAppStore((state) => state.collapse);
  const activeSection = useAppStore((state) => state.activeSection);
  const goToMain = useAppStore((state) => state.goToMain);
  const pending = useNudgeStore((state) => state.pending);
  const getMascotState = useNudgeStore((state) => state.getMascotState);
  const backendStatus = useAppStore((state) => state.backendStatus);

  const mascotState = backendStatus === "error" ? "error" : getMascotState();

  return (
    <motion.aside
      initial={{ x: 280, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 280, opacity: 0 }}
      transition={{ duration: 0.22, ease: [0, 0, 0.2, 1] }}
      className="panel-shell"
    >
      <div className="panel-header">
        <button className="icon-button" onClick={collapse} aria-label="Collapse panel">
          {"<"}
        </button>
        <div className="flex items-center gap-3">
          <Mascot state={mascotState} count={pending.length} />
          <div>
            <div className="text-[14px] font-semibold text-[var(--text-1)]">ARIA</div>
            <div className="text-[11px] text-[var(--text-2)]">
              {activeSection === "compose" ? "Compose" : activeSection === "settings" ? "Settings" : "Quiet precision"}
            </div>
          </div>
        </div>
        {activeSection !== "main" ? (
          <button className="secondary-button" onClick={goToMain}>
            Back
          </button>
        ) : (
          <div className="w-[54px]" />
        )}
      </div>

      <div className="panel-body">
        <AnimatePresence mode="wait">
          {activeSection === "compose" ? (
            <motion.div key="compose" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }}>
              <ComposeView />
            </motion.div>
          ) : activeSection === "settings" ? (
            <motion.div key="settings" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }}>
              <SettingsView />
            </motion.div>
          ) : (
            <motion.div key="main" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} className="flex flex-col gap-4">
              <MainPanel />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.aside>
  );
}
