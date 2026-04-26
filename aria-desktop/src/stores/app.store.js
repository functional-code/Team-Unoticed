import { create } from "zustand";

const useAppStore = create((set) => ({
  backendStatus: "starting",
  isConfigured: false,
  isPanelExpanded: false,
  activeSection: "main",
  composeContext: null,

  setBackendStatus: (backendStatus) => set({ backendStatus }),
  setIsConfigured: (isConfigured) => set({ isConfigured }),
  setPanelExpanded: (isPanelExpanded) => set({ isPanelExpanded }),

  expand: () => {
    set({ isPanelExpanded: true });
    window.aria.panel.expand();
  },

  collapse: () => {
    set({ isPanelExpanded: false, activeSection: "main" });
    window.aria.panel.collapse();
  },

  goToCompose: (type, context = {}) =>
    set({
      activeSection: "compose",
      composeContext: {
        type,
        context,
      },
      isPanelExpanded: true,
    }),

  goToMain: () => set({ activeSection: "main", composeContext: null }),
  goToSettings: () => set({ activeSection: "settings", isPanelExpanded: true }),
}));

export default useAppStore;
