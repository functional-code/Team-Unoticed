import { useEffect } from "react";
import useAppStore from "../stores/app.store";
import useComposeStore from "../stores/compose.store";

export default function ComposeView() {
  const composeContext = useAppStore((state) => state.composeContext);
  const goToMain = useAppStore((state) => state.goToMain);
  const {
    type,
    draft,
    to,
    subject,
    isDrafting,
    isSending,
    error,
    lastResult,
    hydrate,
    generateDraft,
    updateDraft,
    updateField,
    send,
  } = useComposeStore();

  useEffect(() => {
    if (!composeContext) {
      return;
    }
    hydrate(composeContext.type, composeContext.context);
    generateDraft(composeContext.type, composeContext.context);
  }, [composeContext, generateDraft, hydrate]);

  return (
    <section className="flex flex-col gap-4">
      <div>
        <div className="section-title">Compose</div>
        <div className="mt-1 text-[12px] text-[var(--text-2)]">
          {type === "reply" ? "ARIA drafts. You review and send." : "Capture the next step without leaving the panel."}
        </div>
      </div>

      {type === "reply" ? (
        <div className="grid grid-cols-1 gap-3">
          <label className="field">
            <span className="meta-label">To</span>
            <input className="input" value={to} onChange={(event) => updateField("to", event.target.value)} />
          </label>
          <label className="field">
            <span className="meta-label">Subject</span>
            <input className="input" value={subject} onChange={(event) => updateField("subject", event.target.value)} />
          </label>
        </div>
      ) : null}

      <label className="field">
        <span className="meta-label">Draft</span>
        <textarea
          className="textarea min-h-[180px]"
          value={draft}
          onChange={(event) => updateDraft(event.target.value)}
          placeholder={isDrafting ? "Drafting..." : "Write the next step here."}
        />
      </label>

      {error ? <div className="text-[12px] text-[var(--red)]">{error}</div> : null}
      {lastResult ? <div className="text-[12px] text-[var(--green)]">Saved locally.</div> : null}

      <div className="flex items-center gap-2">
        <button className="primary-button" onClick={send} disabled={isDrafting || isSending || !draft.trim()}>
          {isSending ? "Sending..." : type === "reply" ? "Send" : "Save"}
        </button>
        <button className="secondary-button" onClick={goToMain}>
          Cancel
        </button>
      </div>
    </section>
  );
}
