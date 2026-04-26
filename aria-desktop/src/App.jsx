import { useEffect, useState } from "react";
import CollapsedStrip from "./components/CollapsedStrip";
import SetupFlow from "./components/SetupFlow";
import SidePanel from "./components/SidePanel";
import ToastCard from "./components/ToastCard";
import { useAuth } from "./context/AuthContext";
import { isFirebaseConfigured } from "./lib/firebase";
import LoginPage from "./pages/LoginPage";
import OAuthCallbackPage from "./pages/OAuthCallbackPage";
import useAppStore from "./stores/app.store";
import useContextStore from "./stores/context.store";
import useNudgeStore from "./stores/nudge.store";
import useSettingsStore from "./stores/settings.store";
import useVoiceStore from "./stores/voice.store";

function usePanelBoot() {
  const setBackendStatus = useAppStore((state) => state.setBackendStatus);
  const setIsConfigured = useAppStore((state) => state.setIsConfigured);
  const isConfigured = useAppStore((state) => state.isConfigured);
  const refreshSettings = useSettingsStore((state) => state.refresh);

  useEffect(() => {
    let cancelled = false;

    async function refreshStatus() {
      try {
        const [health, setup] = await Promise.all([
          fetch("http://127.0.0.1:8742/health").then((res) => res.json()),
          window.aria.api.get("/api/setup/status"),
        ]);

        if (cancelled) {
          return;
        }

        setBackendStatus(health.status === "ok" ? "ready" : "error");
        setIsConfigured(Boolean(setup.is_configured));
        if (setup.is_configured) {
          refreshSettings();
        }
      } catch (error) {
        if (!cancelled) {
          setBackendStatus("error");
        }
      }
    }

    refreshStatus();
    const interval = window.setInterval(refreshStatus, 30000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [refreshSettings, setBackendStatus, setIsConfigured]);

  useEffect(() => {
    if (
      !isConfigured ||
      window.location.hash === "#toast" ||
      window.location.hash === "#onboard"
    ) {
      return;
    }
    refreshSettings();
  }, [isConfigured, refreshSettings]);
}

function useRendererEvents(setActiveToast) {
  const setBackendStatus = useAppStore((state) => state.setBackendStatus);
  const setPanelExpanded = useAppStore((state) => state.setPanelExpanded);
  const setIsConfigured = useAppStore((state) => state.setIsConfigured);
  const goToSettings = useAppStore((state) => state.goToSettings);
  const startVoice = useVoiceStore((state) => state.start);
  const stopVoice = useVoiceStore((state) => state.stop);
  const voiceState = useVoiceStore((state) => state.state);

  useEffect(() => {
    const offToast = window.aria.on("toast:data", (nudge) => setActiveToast(nudge));
    const offBackend = window.aria.on("backend:status", (status) =>
      setBackendStatus(status)
    );
    const offConfigured = window.aria.on("app:configured", () => {
      setIsConfigured(true);
      setPanelExpanded(true);
    });
    const offNavigate = window.aria.on("navigate", (destination) => {
      if (destination === "settings") {
        goToSettings();
      }
    });
    const offVoice = window.aria.on("voice:toggle", async () => {
      if (voiceState === "listening") {
        await stopVoice();
      } else {
        await startVoice();
      }
    });

    return () => {
      offToast?.();
      offBackend?.();
      offConfigured?.();
      offNavigate?.();
      offVoice?.();
    };
  }, [
    goToSettings,
    setBackendStatus,
    setActiveToast,
    setIsConfigured,
    setPanelExpanded,
    startVoice,
    stopVoice,
    voiceState,
  ]);
}

function PanelView() {
  const isPanelExpanded = useAppStore((state) => state.isPanelExpanded);
  const isConfigured = useAppStore((state) => state.isConfigured);
  const fetchPending = useNudgeStore((state) => state.fetchPending);
  const refreshContext = useContextStore((state) => state.refresh);
  const refreshSettings = useSettingsStore((state) => state.refresh);

  useEffect(() => {
    fetchPending();
    refreshContext();
    refreshSettings();
  }, [fetchPending, refreshContext, refreshSettings]);

  useEffect(() => {
    const pendingInterval = window.setInterval(
      fetchPending,
      isPanelExpanded ? 30000 : 90000
    );
    const contextInterval = window.setInterval(refreshContext, 60000);
    const settingsInterval = window.setInterval(refreshSettings, 30000);
    return () => {
      window.clearInterval(pendingInterval);
      window.clearInterval(contextInterval);
      window.clearInterval(settingsInterval);
    };
  }, [fetchPending, isPanelExpanded, refreshContext, refreshSettings]);

  return (
    <div className="aria-shell">
      {isPanelExpanded && isConfigured ? <SidePanel /> : <CollapsedStrip />}
    </div>
  );
}

function AuthLoadingScreen() {
  return (
    <div
      style={{
        width: "100%",
        height: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--aria-bg)",
        color: "var(--aria-text)",
      }}
    >
      <div
        className="glass-strong"
        style={{
          borderRadius: 18,
          padding: "24px 28px",
          textAlign: "center",
          minWidth: 240,
        }}
      >
        <div
          style={{
            fontSize: 16,
            fontWeight: 700,
            marginBottom: 6,
          }}
        >
          Restoring session
        </div>
        <div style={{ fontSize: 12, color: "var(--aria-text-muted)" }}>
          Checking your Firebase sign-in...
        </div>
      </div>
    </div>
  );
}

function SetupWaitingScreen() {
  return (
    <div
      style={{
        width: "100%",
        height: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--aria-bg)",
        color: "var(--aria-text)",
      }}
    >
      <div
        className="glass-strong"
        style={{
          borderRadius: 18,
          padding: "24px 28px",
          textAlign: "center",
          maxWidth: 320,
        }}
      >
        <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>
          Continue setup in ARIA
        </div>
        <div style={{ fontSize: 12, color: "var(--aria-text-muted)" }}>
          Finish onboarding in the setup window to unlock the panel.
        </div>
      </div>
    </div>
  );
}

function AuthGate({ view, children }) {
  const { loading, user } = useAuth();

  if (!isFirebaseConfigured) {
    return children;
  }

  if (view === "#toast" && (loading || !user)) {
    return <div className="toast-shell" />;
  }

  if (loading) {
    return <AuthLoadingScreen />;
  }

  if (!user) {
    return <LoginPage />;
  }

  return children;
}

function AuthenticatedApp({ view }) {
  const [activeToast, setActiveToast] = useState(null);
  const ignoreToast = useNudgeStore((state) => state.ignore);
  const isConfigured = useAppStore((state) => state.isConfigured);
  const { setupComplete } = useAuth();
  const isReadyForPanel = isConfigured && (!isFirebaseConfigured || setupComplete);

  usePanelBoot();
  useRendererEvents(setActiveToast);

  useEffect(() => {
    if (!isReadyForPanel && view !== "#onboard" && view !== "#toast") {
      window.aria.onboarding.open();
    }
  }, [isReadyForPanel, view]);

  if (view === "#toast") {
    return (
      <div className="toast-shell">
        {activeToast ? (
          <ToastCard
            nudge={activeToast}
            onExpire={async () => {
              await ignoreToast(activeToast.id);
              setActiveToast(null);
              window.aria.toast.hide();
            }}
            onClose={() => {
              setActiveToast(null);
              window.aria.toast.hide();
            }}
          />
        ) : null}
      </div>
    );
  }

  if (view === "#onboard") {
    return <SetupFlow />;
  }

  if (!isReadyForPanel) {
    return <SetupWaitingScreen />;
  }

  return <PanelView />;
}

export default function App() {
  const [view, setView] = useState(window.location.hash || "");
  const [pathname, setPathname] = useState(window.location.pathname || "/");

  useEffect(() => {
    const handleLocationChange = () => {
      setView(window.location.hash || "");
      setPathname(window.location.pathname || "/");
    };

    window.addEventListener("hashchange", handleLocationChange);
    window.addEventListener("popstate", handleLocationChange);
    return () => {
      window.removeEventListener("hashchange", handleLocationChange);
      window.removeEventListener("popstate", handleLocationChange);
    };
  }, []);

  if (pathname === "/auth/google/callback") {
    return <OAuthCallbackPage provider="google" />;
  }

  if (pathname === "/auth/outlook/callback") {
    return <OAuthCallbackPage provider="outlook" />;
  }

  return (
    <AuthGate view={view}>
      <AuthenticatedApp view={view} />
    </AuthGate>
  );
}
