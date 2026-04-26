import { create } from "zustand";

const removeById = (items, id) => items.filter((item) => String(item.id) !== String(id));

const useNudgeStore = create((set, get) => ({
  pending: [],
  resolved: [],
  isLoading: false,

  fetchPending: async () => {
    set({ isLoading: true });
    try {
      const data = await window.aria.api.get("/api/nudges/pending");
      set({ pending: data.nudges || [], isLoading: false });
    } catch (error) {
      set({ isLoading: false });
    }
  },

  fetchResolved: async () => {
    try {
      const data = await window.aria.api.get("/api/nudges/today?status=resolved");
      set({ resolved: data.nudges || [] });
    } catch (error) {
      set({ resolved: [] });
    }
  },

  accept: async (id) => {
    await window.aria.api.post(`/api/nudges/${id}/accept`, {});
    set((state) => ({ pending: removeById(state.pending, id) }));
  },

  snooze: async (id, minutes = 30) => {
    await window.aria.api.post(`/api/nudges/${id}/snooze`, { minutes });
    set((state) => ({ pending: removeById(state.pending, id) }));
  },

  dismiss: async (id) => {
    await window.aria.api.post(`/api/nudges/${id}/dismiss`, {});
    set((state) => ({ pending: removeById(state.pending, id) }));
  },

  ignore: async (id) => {
    await window.aria.api.post(`/api/nudges/${id}/ignore`, {});
    set((state) => ({ pending: removeById(state.pending, id) }));
  },

  getMascotState: () => {
    const pending = get().pending;
    if (!pending.length) {
      return "idle";
    }
    return pending.some((nudge) => nudge.urgency === "urgent" || nudge.score >= 0.8) ? "urgent" : "has_nudge";
  },
}));

export default useNudgeStore;
