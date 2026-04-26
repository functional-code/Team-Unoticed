import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { isFirebaseConfigured, logout } from "../lib/firebase";
import useSettingsStore from "../stores/settings.store";

export default function SettingsView() {
  const [isSigningOut, setIsSigningOut] = useState(false);
  const { user } = useAuth();
  const settings = useSettingsStore((state) => state.settings);
  const accounts = useSettingsStore((state) => state.accounts);
  const connectors = useSettingsStore((state) => state.connectors);
  const isSaving = useSettingsStore((state) => state.isSaving);
  const updateLocal = useSettingsStore((state) => state.updateLocal);
  const save = useSettingsStore((state) => state.save);
  const pickNotesFolder = useSettingsStore((state) => state.pickNotesFolder);

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      await logout();
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <section className="flex flex-col gap-4">
      <div>
        <div className="section-title">Settings</div>
        <div className="mt-1 text-[12px] text-[var(--text-2)]">
          Accounts, quiet hours, connector health, and local storage.
        </div>
      </div>

      <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-raised)] p-4">
        <div className="panel-section-header">
          <span className="section-title">Authentication</span>
          {isFirebaseConfigured ? (
            <button
              className="secondary-button"
              disabled={isSigningOut}
              onClick={handleSignOut}
            >
              {isSigningOut ? "Signing out..." : "Sign out"}
            </button>
          ) : (
            <span className="meta-label">Disabled</span>
          )}
        </div>
        {isFirebaseConfigured ? (
          <div className="mt-3">
            <div className="text-[13px] font-medium text-[var(--text-1)]">
              {user?.displayName || user?.email || "Signed in"}
            </div>
            {user?.email ? (
              <div className="mt-1 text-[11px] text-[var(--text-2)]">
                {user.email}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="mt-3 text-[12px] text-[var(--text-2)]">
            Firebase auth will turn on after you add the VITE_FIREBASE_* values
            to aria-desktop/.env.
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="field">
          <span className="meta-label">Focus start</span>
          <input
            className="input"
            type="time"
            value={settings.focus_start || "09:00"}
            onChange={(event) => updateLocal("focus_start", event.target.value)}
          />
        </label>
        <label className="field">
          <span className="meta-label">Focus end</span>
          <input
            className="input"
            type="time"
            value={settings.focus_end || "12:00"}
            onChange={(event) => updateLocal("focus_end", event.target.value)}
          />
        </label>
      </div>

      <label className="field">
        <span className="meta-label">Nudge intensity</span>
        <select
          className="input"
          value={settings.nudge_intensity || "medium"}
          onChange={(event) => updateLocal("nudge_intensity", event.target.value)}
        >
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
      </label>

      <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-raised)] p-4">
        <div className="panel-section-header">
          <span className="section-title">Notes folder</span>
          <button className="secondary-button" onClick={pickNotesFolder}>
            Choose
          </button>
        </div>
        <div className="mt-2 font-mono text-[11px] text-[var(--text-2)]">
          {settings.notes_folder_path || "Not configured"}
        </div>
      </div>

      <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-raised)] p-4">
        <div className="panel-section-header">
          <span className="section-title">Accounts</span>
          <span className="meta-label">{accounts.length}</span>
        </div>
        <div className="mt-3 flex flex-col gap-2">
          {accounts.length ? (
            accounts.map((account) => (
              <div
                key={account.id}
                className="flex items-center justify-between rounded-[5px] border border-[var(--border)] bg-[var(--bg-base)] px-3 py-2"
              >
                <div>
                  <div className="text-[12px] text-[var(--text-1)]">
                    {account.email || account.provider}
                  </div>
                  <div className="text-[11px] text-[var(--text-2)]">
                    {account.provider}
                  </div>
                </div>
                <span className="status-pill status-ok">connected</span>
              </div>
            ))
          ) : (
            <div className="text-[12px] text-[var(--text-2)]">
              No connected accounts yet.
            </div>
          )}
        </div>
      </div>

      <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-raised)] p-4">
        <div className="panel-section-header">
          <span className="section-title">Connector health</span>
          <span className="meta-label">{connectors.length}</span>
        </div>
        <div className="mt-3 flex flex-col gap-2">
          {connectors.length ? (
            connectors.map((connector) => (
              <div
                key={connector.connector}
                className="flex items-center justify-between rounded-[5px] border border-[var(--border)] bg-[var(--bg-base)] px-3 py-2"
              >
                <span className="text-[12px] text-[var(--text-1)]">
                  {connector.connector}
                </span>
                <span className={`status-pill status-${connector.status || "ok"}`}>
                  {connector.status || "ok"}
                </span>
              </div>
            ))
          ) : (
            <div className="text-[12px] text-[var(--text-2)]">
              No connector health reported yet.
            </div>
          )}
        </div>
      </div>

      <button
        className="primary-button"
        onClick={() =>
          save({
            focus_start: settings.focus_start,
            focus_end: settings.focus_end,
            nudge_intensity: settings.nudge_intensity,
            notes_folder_path: settings.notes_folder_path,
          })
        }
      >
        {isSaving ? "Saving..." : "Save settings"}
      </button>
    </section>
  );
}
