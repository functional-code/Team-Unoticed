import { create } from "zustand";

const defaultSettings = {
  focus_start: "09:00",
  focus_end: "12:00",
  nudge_intensity: "medium",
  silent_weekends: false,
  eod_summary: false,
  eod_time: "17:00",
  whisper_model: "tiny",
  start_on_login: false,
  notes_folder_path: "",
};

const useSettingsStore = create((set, get) => ({
  settings: defaultSettings,
  accounts: [],
  connectors: [],
  isSaving: false,

  refresh: async () => {
    try {
      const [settings, accounts, connectors] = await Promise.all([
        window.aria.api.get("/api/settings"),
        window.aria.api.get("/api/accounts"),
        window.aria.api.get("/api/health"),
      ]);
      set({
        settings: { ...defaultSettings, ...settings },
        accounts: Array.isArray(accounts) ? accounts : [],
        connectors: Array.isArray(connectors) ? connectors : [],
      });
    } catch (error) {
      set({
        accounts: [],
        connectors: [],
      });
    }
  },

  updateLocal: (field, value) =>
    set((state) => ({
      settings: {
        ...state.settings,
        [field]: value,
      },
    })),

  save: async (updates) => {
    set({ isSaving: true });
    try {
      await window.aria.api.patch("/api/settings", { updates });
      set((state) => ({
        isSaving: false,
        settings: {
          ...state.settings,
          ...updates,
        },
      }));
    } catch (error) {
      set({ isSaving: false });
    }
  },

  pickNotesFolder: async () => {
    const path = await window.aria.system.openFolder();
    if (!path) {
      return;
    }
    get().updateLocal("notes_folder_path", path);
    await get().save({ notes_folder_path: path });
  },
}));

export default useSettingsStore;
