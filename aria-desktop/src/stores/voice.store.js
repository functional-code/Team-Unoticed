import { create } from "zustand";
import { cancelVoiceCapture, startVoiceCapture, stopVoiceCapture } from "../lib/voiceRecorder";
import useAppStore from "./app.store";

let timerId = null;

const useVoiceStore = create((set, get) => ({
  state: "idle",
  transcript: "",
  intent: null,
  recordingSeconds: 0,
  error: null,

  start: async () => {
    if (get().state === "listening" || get().state === "processing") {
      return;
    }

    try {
      await window.aria.api.post("/api/voice/start", {});
      await startVoiceCapture();
      if (timerId) {
        window.clearInterval(timerId);
      }
      timerId = window.setInterval(() => {
        set((state) => ({ recordingSeconds: state.recordingSeconds + 1 }));
      }, 1000);
      set({
        state: "listening",
        transcript: "",
        intent: null,
        recordingSeconds: 0,
        error: null,
      });
    } catch (error) {
      cancelVoiceCapture();
      set({
        state: "error",
        error: error.message || "Could not start voice recording.",
        recordingSeconds: 0,
      });
    }
  },

  stop: async () => {
    if (get().state !== "listening" && get().state !== "processing") {
      return null;
    }

    try {
      set({ state: "processing", error: null });
      const recording = await stopVoiceCapture();
      const payload = {
        audio_base64: recording.audioBase64,
        mime_type: recording.mimeType,
      };
      const finalResult = await window.aria.api.post("/api/voice/stop", payload);
      if (timerId) {
        window.clearInterval(timerId);
        timerId = null;
      }
      set({
        state: "ready",
        transcript: finalResult.transcript || "",
        intent: finalResult,
        recordingSeconds: 0,
        error: null,
      });
      const hasVoiceContent =
        Boolean(finalResult.transcript) || Boolean(finalResult.context?.content);
      if (hasVoiceContent) {
        useAppStore.getState().expand();
        useAppStore.getState().goToCompose(finalResult.intent || "free", {
          ...finalResult.context,
          voice_transcript: finalResult.transcript || "",
        });
      }
      return finalResult;
    } catch (error) {
      cancelVoiceCapture();
      set({
        state: "error",
        error: error.message || "Voice transcription failed.",
        recordingSeconds: 0,
      });
      return null;
    }
  },

  reset: () => {
    if (timerId) {
      window.clearInterval(timerId);
      timerId = null;
    }
    cancelVoiceCapture();
    set({
      state: "idle",
      transcript: "",
      intent: null,
      recordingSeconds: 0,
      error: null,
    });
  },
}));

export default useVoiceStore;
