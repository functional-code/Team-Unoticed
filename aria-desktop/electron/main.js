const fs = require("fs");
const { app, BrowserWindow, dialog, globalShortcut, ipcMain, Menu, powerMonitor, screen, shell } = require("electron");
const path = require("path");
const { spawn, spawnSync } = require("child_process");

let panelWindow = null;
let toastWindow = null;
let onboardWindow = null;
let backendProcess = null;
let backendPollInterval = null;
let toastPollInterval = null;
let panelExpanded = false;
let activeToastId = null;
const BACKEND_PORT = 8742;

function getStartUrl(hash = "") {
  const base = app.isPackaged
    ? `file://${path.join(__dirname, "../dist/index.html")}`
    : "http://127.0.0.1:5173";
  return `${base}${hash}`;
}

function getBackendPath() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "backend")
    : path.join(__dirname, "../../aria-backend");
}

function getPresentationNotesPath() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "presentation-demo", "notes")
    : path.join(__dirname, "../../presentation-demo/notes");
}

function isHealthyBackendResponse(response) {
  return response?.ok;
}

async function isBackendRunning() {
  try {
    const response = await fetch(`http://127.0.0.1:${BACKEND_PORT}/health`);
    return isHealthyBackendResponse(response);
  } catch (error) {
    return false;
  }
}

function isUsablePythonCommand(command) {
  try {
    const result = spawnSync(command, ["--version"], {
      windowsHide: true,
      timeout: 5000,
    });
    return result.status === 0;
  } catch (error) {
    return false;
  }
}

function resolveBackendPythonCommand(backendPath) {
  const candidates = [];
  if (process.env.ARIA_BACKEND_PYTHON) {
    candidates.push(process.env.ARIA_BACKEND_PYTHON);
  }

  const venvPython = path.join(backendPath, ".venv", "Scripts", "python.exe");
  if (fs.existsSync(venvPython)) {
    candidates.push(venvPython);
  }

  candidates.push("python");

  for (const candidate of candidates) {
    if (candidate && isUsablePythonCommand(candidate)) {
      return candidate;
    }
  }

  return "python";
}

function getDisplayBounds() {
  const display = screen.getPrimaryDisplay();
  return display.workAreaSize;
}

function getPanelBounds(expanded) {
  const { width, height } = getDisplayBounds();
  const panelWidth = expanded ? 310 : 48;
  return {
    x: width - panelWidth,
    y: 0,
    width: panelWidth,
    height,
  };
}

function getToastBounds() {
  const { width, height } = getDisplayBounds();
  return {
    x: width - 316,
    y: height - 170,
    width: 300,
    height: 132,
  };
}

function createPanelWindow() {
  panelWindow = new BrowserWindow({
    ...getPanelBounds(false),
    frame: false,
    transparent: true,
    resizable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    focusable: true,
    type: "toolbar",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      devTools: !app.isPackaged,
    },
  });

  panelWindow.loadURL(getStartUrl());
  panelWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
}

function createToastWindow() {
  const bounds = getToastBounds();
  toastWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: 1,
    frame: false,
    transparent: true,
    resizable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    focusable: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      devTools: !app.isPackaged,
    },
  });

  toastWindow.loadURL(getStartUrl("#toast"));
  toastWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
}

function createOnboardWindow() {
  if (onboardWindow) {
    onboardWindow.focus();
    return;
  }

  onboardWindow = new BrowserWindow({
    width: 380,
    height: 560,
    resizable: false,
    maximizable: false,
    minimizable: false,
    backgroundColor: "#080808",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      devTools: !app.isPackaged,
    },
  });

  onboardWindow.once("ready-to-show", () => onboardWindow?.show());
  onboardWindow.on("closed", () => {
    onboardWindow = null;
  });
  onboardWindow.loadURL(getStartUrl("#onboard"));
}

async function apiRequest(method, endpoint, body) {
  const response = await fetch(`http://127.0.0.1:${BACKEND_PORT}${endpoint}`, {
    method,
    headers: {
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!response.ok) {
    const raw = await response.text();
    let message = raw;

    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        message =
          (typeof parsed?.detail === "string" && parsed.detail) ||
          (typeof parsed?.message === "string" && parsed.message) ||
          raw;
      } catch (error) {
        message = raw;
      }
    }

    const apiError = new Error(message || `${method} ${endpoint} failed`);
    apiError.statusCode = response.status;
    throw apiError;
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

function showToast(nudge) {
  if (!toastWindow || !nudge) {
    return;
  }
  const bounds = getToastBounds();
  toastWindow.setBounds(bounds, false);
  toastWindow.showInactive();
  toastWindow.webContents.send("toast:data", nudge);
  activeToastId = String(nudge.id);
}

function hideToast() {
  activeToastId = null;
  if (!toastWindow) {
    return;
  }
  const bounds = getToastBounds();
  toastWindow.hide();
  toastWindow.setBounds({ ...bounds, height: 1 }, false);
}

function expandPanel() {
  panelExpanded = true;
  panelWindow?.setBounds(getPanelBounds(true), false);
  hideToast();
}

function collapsePanel() {
  panelExpanded = false;
  panelWindow?.setBounds(getPanelBounds(false), false);
}

async function startBackend() {
  if (await isBackendRunning()) {
    panelWindow?.webContents.send("backend:status", "ready");
    return;
  }

  const backendPath = getBackendPath();
  const pythonCommand = resolveBackendPythonCommand(backendPath);

  backendProcess = spawn(pythonCommand, ["main.py"], {
    cwd: backendPath,
    env: { ...process.env },
    windowsHide: true,
  });

  backendProcess.stdout?.on("data", (data) => {
    console.log("[aria-backend]", data.toString());
  });

  backendProcess.stderr.on("data", (data) => {
    console.error("[aria-backend]", data.toString());
  });

  backendProcess.on("exit", (code) => {
    if (code !== 0) {
      panelWindow?.webContents.send("backend:status", "error");
    }
  });
}

function startBackendPolling() {
  const tick = async () => {
    try {
      const health = await apiRequest("GET", "/health");
      panelWindow?.webContents.send("backend:status", health.status === "ok" ? "ready" : "error");
    } catch (error) {
      panelWindow?.webContents.send("backend:status", "error");
    }
  };

  tick();
  backendPollInterval = setInterval(tick, 30000);
}

function startToastPolling() {
  const tick = async () => {
    if (panelExpanded || !toastWindow || onboardWindow || !panelWindow) {
      return;
    }

    try {
      const data = await apiRequest("GET", "/api/nudges/pending");
      const nudges = Array.isArray(data?.nudges) ? data.nudges : [];
      const nextNudge = nudges[0];
      if (!nextNudge || String(nextNudge.id) === activeToastId) {
        return;
      }
      showToast(nextNudge);
    } catch (error) {
      // Swallow polling errors and let health polling surface backend state.
    }
  };

  toastPollInterval = setInterval(tick, 45000);
  setTimeout(tick, 10000);
}

function registerShortcuts() {
  const accelerator = process.platform === "darwin" ? "Command+Shift+Space" : "Control+Shift+Space";
  globalShortcut.register(accelerator, () => {
    panelWindow?.webContents.send("voice:toggle");
  });
}

function registerIpc() {
  ipcMain.on("panel:expand", expandPanel);
  ipcMain.on("panel:collapse", collapsePanel);
  ipcMain.on("panel:toggle", () => {
    if (panelExpanded) {
      collapsePanel();
    } else {
      expandPanel();
    }
  });

  ipcMain.on("toast:hide", hideToast);

  ipcMain.on("system:openExternal", (_, url) => {
    if (url) {
      shell.openExternal(url);
    }
  });

  ipcMain.handle("system:openFolder", async () => {
    const owner = onboardWindow || panelWindow || null;
    const result = await dialog.showOpenDialog(owner, { properties: ["openDirectory"] });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle("system:getPresentationNotesPath", async () => {
    const notesPath = getPresentationNotesPath();
    return fs.existsSync(notesPath) ? notesPath : null;
  });

  ipcMain.on("mascot:context-menu", (event) => {
    const menu = Menu.buildFromTemplate([
      { label: "Open ARIA", click: () => expandPanel() },
      { label: "VoiceFlow", click: () => panelWindow?.webContents.send("voice:toggle") },
      { label: "Snooze all 1h", click: () => apiRequest("GET", "/api/nudges/pending").then((data) => {
          const nudges = Array.isArray(data?.nudges) ? data.nudges : [];
          nudges.forEach((nudge) => {
            apiRequest("POST", `/api/nudges/${nudge.id}/snooze`, { minutes: 60 }).catch(() => {});
          });
        }).catch(() => {}) },
      { label: "Settings", click: () => {
          expandPanel();
          panelWindow?.webContents.send("navigate", "settings");
        } },
      { type: "separator" },
      { label: "Quit ARIA", click: () => app.quit() },
    ]);
    menu.popup({ window: BrowserWindow.fromWebContents(event.sender) });
  });

  ipcMain.on("onboarding:open", () => createOnboardWindow());
  ipcMain.on("onboarding:close", () => {
    onboardWindow?.close();
    onboardWindow = null;
  });
  ipcMain.on("app:configured", () => {
    panelWindow?.webContents.send("app:configured");
    expandPanel();
  });

  ipcMain.handle("api:get", (_, endpoint) => apiRequest("GET", endpoint));
  ipcMain.handle("api:post", (_, endpoint, body) => apiRequest("POST", endpoint, body));
  ipcMain.handle("api:patch", (_, endpoint, body) => apiRequest("PATCH", endpoint, body));
  ipcMain.handle("api:delete", (_, endpoint) => apiRequest("DELETE", endpoint));
}

app.whenReady().then(async () => {
  registerIpc();
  createPanelWindow();
  createToastWindow();
  await startBackend();
  startBackendPolling();
  startToastPolling();
  registerShortcuts();

  powerMonitor.on("lock-screen", () => {
    panelWindow?.hide();
    toastWindow?.hide();
  });

  powerMonitor.on("unlock-screen", () => {
    panelWindow?.show();
    if (panelExpanded) {
      expandPanel();
    } else {
      collapsePanel();
    }
  });
});

app.on("window-all-closed", (event) => {
  event.preventDefault();
});

app.on("before-quit", () => {
  clearInterval(backendPollInterval);
  clearInterval(toastPollInterval);
  globalShortcut.unregisterAll();
  if (backendProcess) {
    backendProcess.kill();
  }
});
