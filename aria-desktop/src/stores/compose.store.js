import { create } from "zustand";

function resolvePrimaryAccount(accounts = []) {
  const google = accounts.find((account) => account.provider === "google");
  return (google || accounts[0] || {}).id || "";
}

const useComposeStore = create((set, get) => ({
  type: null,
  context: null,
  draft: "",
  to: "",
  subject: "",
  isDrafting: false,
  isSending: false,
  lastResult: null,
  error: null,

  hydrate: (type, context) =>
    set({
      type,
      context,
      draft: "",
      to: context?.to || "",
      subject: context?.original_subject || "",
      error: null,
      lastResult: null,
    }),

  generateDraft: async (type, context) => {
    set({ isDrafting: true, error: null, lastResult: null });
    try {
      const data = await window.aria.api.post("/api/compose/draft", { type, context });
      set({
        type,
        context,
        draft: data.draft || "",
        to: data.to || context?.to || "",
        subject: data.subject || context?.original_subject || "",
        isDrafting: false,
      });
    } catch (error) {
      set({
        isDrafting: false,
        error: "Draft generation failed.",
      });
    }
  },

  updateDraft: (draft) => set({ draft }),
  updateField: (field, value) => set({ [field]: value }),

  send: async () => {
    const { type, draft, to, subject, context } = get();
    set({ isSending: true, error: null, lastResult: null });

    try {
      const accounts = await window.aria.api.get("/api/accounts");
      const account_id = context?.account_id || resolvePrimaryAccount(accounts);

      if (type === "reply") {
        await window.aria.api.post("/api/actions/send_email", {
          account_id,
          to,
          subject,
          body: draft,
        });
      } else if (type === "event") {
        const date = context?.event_date || new Date().toISOString().slice(0, 10);
        const time = context?.event_time || "09:00";
        const start_iso = `${date}T${time}:00`;
        await window.aria.api.post("/api/actions/create_event", {
          account_id,
          title: context?.title || subject || "New event",
          start_iso,
          end_iso: context?.end_iso || start_iso,
          attendees: context?.attendees || [],
        });
      } else {
        await window.aria.api.post("/api/actions/add_note", {
          content: draft,
        });
      }

      set({
        isSending: false,
        lastResult: "saved",
      });
    } catch (error) {
      set({
        isSending: false,
        error: "Action failed. Check account and connector status.",
      });
    }
  },

  reset: () =>
    set({
      type: null,
      context: null,
      draft: "",
      to: "",
      subject: "",
      isDrafting: false,
      isSending: false,
      lastResult: null,
      error: null,
    }),
}));

export default useComposeStore;
