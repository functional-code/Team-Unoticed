import { useEffect, useMemo, useState } from "react";
import { API } from "../lib/api";

function getProviderLabel(provider) {
  return provider === "google" ? "Google" : "Outlook";
}

export default function OAuthCallbackPage({ provider }) {
  const [state, setState] = useState({
    status: "working",
    message: `Connecting your ${getProviderLabel(provider)} account...`,
  });

  const label = useMemo(() => getProviderLabel(provider), [provider]);

  useEffect(() => {
    let cancelled = false;

    async function completeOAuth() {
      const params = new URLSearchParams(window.location.search);
      const error = params.get("error");
      const code = params.get("code");

      if (error) {
        if (!cancelled) {
          setState({
            status: "error",
            message: `${label} sign-in was cancelled or denied.`,
          });
        }
        return;
      }

      if (!code) {
        if (!cancelled) {
          setState({
            status: "error",
            message: `Missing authorization code from ${label}.`,
          });
        }
        return;
      }

      try {
        const response = await fetch(`${API}/api/accounts/${provider}/complete`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ code }),
        });

        if (!response.ok) {
          let message = `Could not finish ${label} connection.`;
          const raw = await response.text();
          if (raw) {
            try {
              const parsed = JSON.parse(raw);
              message =
                (typeof parsed?.detail === "string" && parsed.detail) ||
                (typeof parsed?.message === "string" && parsed.message) ||
                message;
            } catch (error) {
              message = raw;
            }
          }
          throw new Error(message);
        }

        if (!cancelled) {
          setState({
            status: "success",
            message: `${label} is connected. You can return to ARIA now.`,
          });
        }
      } catch (error) {
        if (!cancelled) {
          setState({
            status: "error",
            message: error.message || `Could not finish ${label} connection.`,
          });
        }
      }
    }

    completeOAuth();
    return () => {
      cancelled = true;
    };
  }, [label, provider]);

  const accentColor =
    state.status === "success"
      ? "var(--aria-success, #22c55e)"
      : state.status === "error"
      ? "var(--aria-danger, #ef4444)"
      : "var(--aria-accent-light)";

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--aria-bg)",
        color: "var(--aria-text)",
        padding: 24,
      }}
    >
      <div
        className="glass-strong"
        style={{
          width: "100%",
          maxWidth: 440,
          borderRadius: 20,
          padding: "32px 28px",
          textAlign: "center",
        }}
      >
        <div
          style={{
            fontSize: 24,
            fontWeight: 800,
            letterSpacing: "-0.02em",
            marginBottom: 8,
            color: accentColor,
          }}
        >
          {label} OAuth
        </div>
        <p style={{ fontSize: 14, color: "var(--aria-text-muted)", marginBottom: 0 }}>
          {state.message}
        </p>
      </div>
    </div>
  );
}
