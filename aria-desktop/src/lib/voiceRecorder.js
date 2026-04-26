let mediaRecorder = null;
let mediaStream = null;
let recordedChunks = [];

function ensureVoiceSupport() {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw new Error("Microphone access is not available in this build.");
  }

  if (typeof MediaRecorder === "undefined") {
    throw new Error("This runtime does not support local voice recording.");
  }
}

function pickMimeType() {
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg",
  ];

  if (typeof MediaRecorder.isTypeSupported !== "function") {
    return "";
  }

  return candidates.find((candidate) => MediaRecorder.isTypeSupported(candidate)) || "";
}

function stopTracks() {
  if (mediaStream) {
    mediaStream.getTracks().forEach((track) => track.stop());
  }
  mediaStream = null;
}

function resetRecorder() {
  mediaRecorder = null;
  recordedChunks = [];
}

function bytesToBase64(buffer) {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;

  for (let index = 0; index < bytes.length; index += chunkSize) {
    const chunk = bytes.subarray(index, index + chunkSize);
    binary += String.fromCharCode(...chunk);
  }

  return window.btoa(binary);
}

export async function startVoiceCapture() {
  ensureVoiceSupport();

  if (mediaRecorder && mediaRecorder.state !== "inactive") {
    return {
      mimeType: mediaRecorder.mimeType || "audio/webm",
      alreadyRecording: true,
    };
  }

  const mimeType = pickMimeType();
  mediaStream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
    },
  });

  recordedChunks = [];
  mediaRecorder = mimeType
    ? new MediaRecorder(mediaStream, { mimeType })
    : new MediaRecorder(mediaStream);

  mediaRecorder.addEventListener("dataavailable", (event) => {
    if (event.data && event.data.size > 0) {
      recordedChunks.push(event.data);
    }
  });

  mediaRecorder.start();
  return {
    mimeType: mediaRecorder.mimeType || mimeType || "audio/webm",
    alreadyRecording: false,
  };
}

export async function stopVoiceCapture() {
  if (!mediaRecorder) {
    return { audioBase64: "", mimeType: "audio/webm", size: 0 };
  }

  const recorder = mediaRecorder;
  const mimeType = recorder.mimeType || "audio/webm";

  return new Promise((resolve, reject) => {
    if (recorder.state === "inactive") {
      stopTracks();
      resetRecorder();
      resolve({ audioBase64: "", mimeType, size: 0 });
      return;
    }

    recorder.addEventListener(
      "stop",
      async () => {
        try {
          const blob = new Blob(recordedChunks, { type: mimeType });
          const audioBase64 = blob.size > 0 ? bytesToBase64(await blob.arrayBuffer()) : "";
          resolve({
            audioBase64,
            mimeType,
            size: blob.size,
          });
        } catch (error) {
          reject(error);
        } finally {
          stopTracks();
          resetRecorder();
        }
      },
      { once: true }
    );

    recorder.addEventListener(
      "error",
      (event) => {
        stopTracks();
        resetRecorder();
        reject(event.error || new Error("Voice recording failed."));
      },
      { once: true }
    );

    try {
      recorder.stop();
    } catch (error) {
      stopTracks();
      resetRecorder();
      reject(error);
    }
  });
}

export function cancelVoiceCapture() {
  if (mediaRecorder && mediaRecorder.state !== "inactive") {
    mediaRecorder.stop();
  } else {
    stopTracks();
    resetRecorder();
  }
}
