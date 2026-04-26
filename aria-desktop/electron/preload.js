const { contextBridge, ipcRenderer } = require("electron");

const allowedEvents = [
  "app:configured",
  "backend:status",
  "navigate",
  "toast:data",
  "voice:toggle",
];

contextBridge.exposeInMainWorld("aria", {
  panel: {
    expand: () => ipcRenderer.send("panel:expand"),
    collapse: () => ipcRenderer.send("panel:collapse"),
    toggle: () => ipcRenderer.send("panel:toggle"),
  },
  toast: {
    hide: () => ipcRenderer.send("toast:hide"),
  },
  mascot: {
    showContextMenu: () => ipcRenderer.send("mascot:context-menu"),
  },
  onboarding: {
    open: () => ipcRenderer.send("onboarding:open"),
    close: () => ipcRenderer.send("onboarding:close"),
  },
  app: {
    configured: () => ipcRenderer.send("app:configured"),
  },
  system: {
    openExternal: (url) => ipcRenderer.send("system:openExternal", url),
    openFolder: () => ipcRenderer.invoke("system:openFolder"),
    getPresentationNotesPath: () => ipcRenderer.invoke("system:getPresentationNotesPath"),
    platform: process.platform,
    version: "0.3.0",
  },
  api: {
    get: (endpoint) => ipcRenderer.invoke("api:get", endpoint),
    post: (endpoint, body) => ipcRenderer.invoke("api:post", endpoint, body),
    patch: (endpoint, body) => ipcRenderer.invoke("api:patch", endpoint, body),
    delete: (endpoint) => ipcRenderer.invoke("api:delete", endpoint),
  },
  on: (channel, callback) => {
    if (!allowedEvents.includes(channel)) {
      return () => {};
    }
    const listener = (_, ...args) => callback(...args);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
});
