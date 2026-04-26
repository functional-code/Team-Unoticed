import Mascot from "./Mascot";
import useAppStore from "../stores/app.store";
import useNudgeStore from "../stores/nudge.store";
import useSettingsStore from "../stores/settings.store";
import useVoiceStore from "../stores/voice.store";

function connectorTone(status) {
  if (status === "ok") {
    return "bg-[var(--green)]";
  }
  if (status === "error") {
    return "bg-[var(--amber)]";
  }
  if (status === "down") {
    return "bg-[var(--red)]";
  }
  return "bg-[var(--text-3)]";
}

export default function CollapsedStrip() {
  const expand = useAppStore((state) => state.expand);
  const backendStatus = useAppStore((state) => state.backendStatus);
  const pending = useNudgeStore((state) => state.pending);
  const getMascotState = useNudgeStore((state) => state.getMascotState);
  const connectors = useSettingsStore((state) => state.connectors);
  const voiceState = useVoiceStore((state) => state.state);
  const recordingSeconds = useVoiceStore((state) => state.recordingSeconds);

  const mascotState =
    backendStatus === "error"
      ? "error"
      : voiceState === "listening"
      ? "listening"
      : voiceState === "processing" || voiceState === "ready"
      ? "thinking"
      : getMascotState();

  return (
    <div className="strip-shell" onClick={expand} onContextMenu={(event) => {
      event.preventDefault();
      window.aria.mascot.showContextMenu();
    }}>
      <div className="mt-6 flex flex-col items-center gap-3">
        <Mascot state={mascotState} count={pending.length} />
        {voiceState === "listening" ? (
          <div className="font-mono text-[10px] text-[var(--green)]">
            0:{String(recordingSeconds).padStart(2, "0")}
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex flex-col items-center gap-2">
        {(connectors.length ? connectors : [{ connector: "backend", status: backendStatus === "ready" ? "ok" : "down" }]).slice(0, 4).map((connector) => (
          <div
            key={connector.connector}
            className={`h-[4px] w-[4px] rounded-full ${connectorTone(connector.status)}`}
            title={connector.connector}
          />
        ))}
      </div>
    </div>
  );
}
