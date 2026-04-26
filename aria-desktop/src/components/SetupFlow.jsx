import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { cancelVoiceCapture, startVoiceCapture, stopVoiceCapture } from "../lib/voiceRecorder";
import useAppStore from "../stores/app.store";

const steps = ["welcome", "google", "notes", "focus", "voice", "done"];
const defaultGoogleStatus = {
  status: "pending",
  email: null,
  available: true,
  message: null,
};

function StepDots({ current }) {
  return (
    <div className="mb-8 flex items-center gap-2">
      {steps.map((step, index) => (
        <div
          key={step}
          className={`rounded-full transition-all ${index === current ? "h-[6px] w-[18px] bg-[var(--blue)]" : index < current ? "h-[4px] w-[4px] bg-[var(--green)]" : "h-[4px] w-[4px] bg-[var(--border)]"}`}
        />
      ))}
    </div>
  );
}

export default function SetupFlow() {
  const [step, setStep] = useState(0);
  const [googleStatus, setGoogleStatus] = useState(defaultGoogleStatus);
  const [notesPath, setNotesPath] = useState("");
  const [focusStart, setFocusStart] = useState("09:00");
  const [focusEnd, setFocusEnd] = useState("12:00");
  const [voiceResult, setVoiceResult] = useState("");
  const [voiceError, setVoiceError] = useState("");
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [voiceProcessing, setVoiceProcessing] = useState(false);
  const [presentationNotesPath, setPresentationNotesPath] = useState("");
  const [saving, setSaving] = useState(false);
  const setConfigured = useAppStore((state) => state.setIsConfigured);
  const { completeSetup } = useAuth();

  const current = steps[step];

  useEffect(() => {
    let polling = null;
    if (current === "google") {
      const poll = async () => {
        try {
          const status = await window.aria.api.get("/api/accounts/google/status");
          setGoogleStatus(status);
          if (status.status === "connected") {
            window.setTimeout(() => setStep((value) => Math.min(value + 1, steps.length - 1)), 1500);
          }
        } catch (error) {
          setGoogleStatus({
            ...defaultGoogleStatus,
            available: false,
            message: error.message || "Could not check Google connection status.",
          });
        }
      };
      poll();
      polling = window.setInterval(poll, 2000);
    }
    return () => {
      if (polling) {
        window.clearInterval(polling);
      }
    };
  }, [current]);

  useEffect(() => {
    let mounted = true;

    async function loadPresentationNotesPath() {
      try {
        const path = await window.aria.system.getPresentationNotesPath?.();
        if (mounted && path) {
          setPresentationNotesPath(path);
        }
      } catch (error) {
        if (mounted) {
          setPresentationNotesPath("");
        }
      }
    }

    loadPresentationNotesPath();
    return () => {
      mounted = false;
      cancelVoiceCapture();
    };
  }, []);

  const content = useMemo(() => {
    if (current === "welcome") {
      return (
        <>
          <div className="onboard-mark">A</div>
          <h1 className="text-[26px] font-bold tracking-[-0.015em] text-[var(--text-1)]">Meet ARIA.</h1>
          <p className="onboard-copy">
            A quiet assistant that learns your patterns and gets ahead of you. No chatbots. No prompts. Just the right nudge at the right time.
          </p>
          <button className="primary-button w-full justify-center" onClick={() => setStep(1)}>
            Get started
          </button>
          <p className="text-center text-[11px] text-[var(--text-3)]">Runs entirely on your device. Nothing leaves unless you send it.</p>
        </>
      );
    }

    if (current === "google") {
      return (
        <>
          <h2 className="onboard-title">Connect your calendar</h2>
          <p className="onboard-copy">
            ARIA reads your events and email to understand your day. OAuth is the same connection any calendar app uses.
          </p>
          <button
            className="primary-button w-full justify-center"
            onClick={async () => {
              try {
                const data = await window.aria.api.post("/api/accounts/google/start", {});
                if (data.auth_url) {
                  setGoogleStatus((current) => ({
                    ...current,
                    message: null,
                  }));
                  window.aria.system.openExternal(data.auth_url);
                }
              } catch (error) {
                setGoogleStatus((current) => ({
                  ...current,
                  message: error.message || "Could not start Google sign-in.",
                }));
              }
            }}
          >
            {googleStatus.status === "connected"
              ? "Connected"
              : googleStatus.status === "unavailable"
              ? "Google setup required"
              : "Connect Google"}
          </button>
          {googleStatus.email ? <div className="status-pill status-ok">{googleStatus.email}</div> : null}
          {googleStatus.message ? (
            <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-raised)] p-3 text-[12px] text-[var(--text-2)]">
              {googleStatus.message}
            </div>
          ) : null}
          <button className="text-[11px] text-[var(--text-2)]" onClick={() => setStep(2)}>
            Skip for now
          </button>
        </>
      );
    }

    if (current === "notes") {
      return (
        <>
          <h2 className="onboard-title">Where are your notes?</h2>
          <p className="onboard-copy">Any folder with text files. Obsidian, markdown, anything local.</p>
          <button
            className="secondary-button w-full justify-center"
            onClick={async () => {
              const path = await window.aria.system.openFolder();
              if (path) {
                setNotesPath(path);
              }
            }}
          >
            Choose folder
          </button>
          {presentationNotesPath ? (
            <button
              className="secondary-button w-full justify-center"
              onClick={() => setNotesPath(presentationNotesPath)}
            >
              Use presentation notes
            </button>
          ) : null}
          <div className="min-h-[18px] font-mono text-[11px] text-[var(--text-2)]">{notesPath || "No folder selected"}</div>
          <button className="primary-button w-full justify-center" onClick={() => setStep(3)}>
            Continue
          </button>
        </>
      );
    }

    if (current === "focus") {
      return (
        <>
          <h2 className="onboard-title">When should ARIA go quiet?</h2>
          <p className="onboard-copy">During these hours, only urgent nudges will appear.</p>
          <div className="grid w-full grid-cols-2 gap-3">
            <label className="field">
              <span className="meta-label">From</span>
              <input className="input" type="time" value={focusStart} onChange={(event) => setFocusStart(event.target.value)} />
            </label>
            <label className="field">
              <span className="meta-label">To</span>
              <input className="input" type="time" value={focusEnd} onChange={(event) => setFocusEnd(event.target.value)} />
            </label>
          </div>
          <button className="primary-button w-full justify-center" onClick={() => setStep(4)}>
            Set hours
          </button>
        </>
      );
    }

    if (current === "voice") {
      return (
        <>
          <h2 className="onboard-title">Try speaking to ARIA.</h2>
          <p className="onboard-copy">
            Hold Ctrl+Shift+Space or use the button below. ARIA records locally, transcribes on device, then sends only the transcript to Ollama for intent parsing.
          </p>
          <button
            className="secondary-button w-full justify-center"
            onClick={async () => {
              if (voiceProcessing) {
                return;
              }

              if (!voiceRecording) {
                setVoiceError("");
                setVoiceResult("");
                try {
                  await window.aria.api.post("/api/voice/start", {});
                  await startVoiceCapture();
                  setVoiceRecording(true);
                } catch (error) {
                  setVoiceRecording(false);
                  setVoiceError(error.message || "Could not access the microphone.");
                }
                return;
              }

              setVoiceProcessing(true);
              try {
                const recording = await stopVoiceCapture();
                const result = await window.aria.api.post("/api/voice/stop", {
                  audio_base64: recording.audioBase64,
                  mime_type: recording.mimeType,
                });
                setVoiceResult(result.transcript || result.context?.content || result.message || "Voice route is ready.");
                setVoiceError("");
              } catch (error) {
                setVoiceError(error.message || "Could not transcribe voice input.");
              } finally {
                setVoiceRecording(false);
                setVoiceProcessing(false);
              }
            }}
          >
            {voiceProcessing ? "Processing..." : voiceRecording ? "Stop and transcribe" : "Start voice test"}
          </button>
          {voiceError ? (
            <div className="rounded-[8px] border border-[var(--red)]/20 bg-[var(--bg-raised)] p-3 text-[12px] text-[var(--red)]">
              {voiceError}
            </div>
          ) : null}
          {voiceResult ? <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-raised)] p-3 text-[12px] text-[var(--text-2)]">{voiceResult}</div> : null}
          <button className="primary-button w-full justify-center" onClick={() => setStep(5)}>
            Continue
          </button>
        </>
      );
    }

    return (
      <>
        <div className="onboard-mark success">A</div>
        <h2 className="onboard-title">ARIA is learning.</h2>
        <p className="onboard-copy">
          It takes a few days to learn your patterns. In the meantime, ARIA will surface suggestions based on your calendar.
        </p>
        <div className="status-pill status-warning">Day 1 of 7 · Watching quietly</div>
        <button
          className="primary-button w-full justify-center"
          onClick={async () => {
            setSaving(true);
            try {
              await window.aria.api.patch("/api/settings", {
                updates: {
                  focus_start: focusStart,
                  focus_end: focusEnd,
                  notes_folder_path: notesPath,
                },
              });
              await window.aria.api.post("/api/setup/complete", {});
              completeSetup();
              setConfigured(true);
              window.aria.app.configured();
              window.aria.onboarding.close();
            } finally {
              setSaving(false);
            }
          }}
        >
          {saving ? "Saving..." : "Open ARIA"}
        </button>
      </>
    );
  }, [
    completeSetup,
    current,
    focusEnd,
    focusStart,
    googleStatus,
    notesPath,
    presentationNotesPath,
    saving,
    setConfigured,
    voiceError,
    voiceProcessing,
    voiceRecording,
    voiceResult,
  ]);

  return (
    <div className="onboard-shell">
      <div className="onboard-card">
        <StepDots current={step} />
        <div className="flex flex-col gap-5">{content}</div>
      </div>
    </div>
  );
}
