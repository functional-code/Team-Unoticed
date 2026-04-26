import { create } from "zustand";

const useContextStore = create((set) => ({
  workload_state: "normal",
  focus_remaining_minutes: null,
  meeting_in_minutes: null,
  open_tasks_count: 0,
  predicted_next_activity: "focus",

  refresh: async () => {
    try {
      const data = await window.aria.api.get("/api/context/current");
      set(data);
    } catch (error) {
      set({
        workload_state: "normal",
        focus_remaining_minutes: null,
        meeting_in_minutes: null,
        open_tasks_count: 0,
        predicted_next_activity: "focus",
      });
    }
  },
}));

export default useContextStore;
