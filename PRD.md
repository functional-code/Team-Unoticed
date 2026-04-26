# ARIA Desktop — Product Requirements Document v2
**Revised: April 2026**
**Platform: Windows 10/11 (primary) · macOS 13+ (secondary)**
**Stack: Electron · React · HeroUI · Zustand · Python FastAPI · Ollama · faster-whisper**

---

## How to use this PRD with Cursor

At the start of every Cursor session, paste this:

```
Read this entire PRD before writing any code.
Then read the existing codebase in full:
  - aria-backend/ (FastAPI daemon, all connectors, engine, storage)
  - aria-desktop/ (Electron shell, React frontend)
  - aria-mobile/ (Expo scaffold)
  - start_all.bat (launch script)
  - .env.example

After reading both, report:
1. Exact file names and functions relevant to the task
2. What already exists that you will build on
3. What is missing that you will create
4. Any conflicts between existing code and this PRD

Then ask for the specific task. Do not write any code until asked.
```

---

## Table of Contents

1. [Product Vision](#1-product-vision)
2. [What Exists — Codebase Reference](#2-what-exists--codebase-reference)
3. [Core Feature Set (v1 scope)](#3-core-feature-set-v1-scope)
4. [Design Language](#4-design-language)
5. [The Mascot System](#5-the-mascot-system)
6. [Window Architecture](#6-window-architecture)
7. [Side Panel — Full Specification](#7-side-panel--full-specification)
8. [Toast Nudge Card](#8-toast-nudge-card)
9. [Quick Reply System](#9-quick-reply-system)
10. [VoiceFlow — Local Voice Input](#10-voiceflow--local-voice-input)
11. [Onboarding](#11-onboarding)
12. [Local-First Processing Rules](#12-local-first-processing-rules)
13. [Backend API Contract](#13-backend-api-contract)
14. [State Management](#14-state-management)
15. [Security](#15-security)
16. [Performance Targets](#16-performance-targets)
17. [Build Order](#17-build-order)

---

## 1. Product Vision

ARIA is a proactive AI assistant that lives permanently on the right edge of your screen.
It watches your calendar, email, notes, and habits. It surfaces what you need before you ask.
When you need to respond to something, it drafts it. When you want to speak, it listens.

**The experience in one sentence:**
A calm, intelligent presence at the side of your screen that makes you feel like you have a
personal assistant who knows your work intimately and never interrupts at the wrong moment.

**What makes ARIA different from every other AI assistant:**
- It runs entirely on your device. Your data never leaves unless you explicitly send something.
- It doesn't wait to be asked. It surfaces things proactively based on learned patterns.
- It has no chat interface. No prompt box. No "ask me anything." It acts, not responds.
- The UI is a thin strip — nearly invisible — until you need it.

**Core design rules that cannot be compromised:**
1. **Local first.** Ollama runs all inference. No internet required after setup.
2. **No tab bar.** The panel adapts to context. One surface, not a multi-tab app.
3. **Silence is a feature.** ARIA suppresses itself aggressively. Fewer, better nudges.
4. **Draft, don't dictate.** For replies: AI writes, human reviews, human sends. One click.
5. **Voice is a shortcut, not the interface.** Whisper transcribes locally. Fast and private.

---

## 2. What Exists — Codebase Reference

**Cursor must read these files before any session. This section maps the codebase so
Cursor knows exactly where to look and what to build on versus what to replace.**

### aria-backend/ — The Python Daemon

| File | What it does | Build on or replace? |
|---|---|---|
| `main.py` | Entry point, starts FastAPI + scheduler | Build on |
| `api_main.py` | All FastAPI routes, port 8742 | Build on — add new endpoints |
| `scheduler.py` | APScheduler 15-min ingestion loop | Build on — add voice + nightly retrain |
| `storage/db.py` | SQLite schema + CRUD for events, nudges, tasks, settings | Build on |
| `storage/memory.py` | ChromaDB vector store (currently single collection) | Replace — split into 3 collections |
| `connectors/google_calendar.py` | Fetches Google Calendar events via OAuth2 | Build on |
| `connectors/gmail.py` | Fetches Gmail messages | Build on |
| `connectors/activitywatch.py` | Reads app focus data from ActivityWatch localhost:5600 | Build on |
| `connectors/notes_watcher.py` | watchdog on local notes folder | Build on |
| `engine/context_fusion.py` | Merges all signals into context vector | Build on |
| `engine/interrupt_gate.py` | Decides if user can be interrupted | Build on — add voice suppression |
| `engine/urgency_engine.py` | Scores and queues nudges | Build on — add TTL fix |
| `engine/behavior_model.py` | Markov chain + workload classifier | Build on — add GNN gate |
| `engine/suggestion_gen.py` | Calls LLM to write nudge text | Replace — Ollama first, add entity context |
| `requirements.txt` | Python deps | Add: faster-whisper, cryptography, keyring |

### aria-desktop/ — The Electron App

| File | What it does | Status |
|---|---|---|
| `electron/main.js` | Electron main process | Needs full rewrite per this PRD |
| `electron/preload.js` | contextBridge IPC | Needs rewrite |
| `src/main.jsx` | React entry point | Fix blank render bug |
| `src/App.jsx` | Root component + routing | Replace with panel-based layout |
| `src/components/` | Existing components | Audit — keep what works |
| `package.json` | Node deps incl. @heroui/react, framer-motion, zustand | Add: concurrently, wait-on |

### Known bugs to fix before building new features

```
1. localhost:5173 renders blank white page
   Root cause: likely HeroUIProvider missing or Tailwind not imported in main.jsx
   Fix in: src/main.jsx + src/App.jsx

2. Electron opens in a browser tab instead of a desktop window
   Root cause: main.js creates a standard BrowserWindow without always-on-top/no-frame
   Fix in: electron/main.js

3. Nudges never expire
   Root cause: urgency_engine.py has no TTL check
   Fix in: engine/urgency_engine.py

4. Ollama is fallback, not primary
   Root cause: suggestion_gen.py calls OpenRouter first
   Fix in: engine/suggestion_gen.py — swap order
```

---

## 3. Core Feature Set (v1 scope)

These are the only features that ship in v1. Nothing else.

| # | Feature | Local or cloud? |
|---|---|---|
| 1 | Proactive nudges based on calendar + behavior patterns | 100% local |
| 2 | Mascot-driven side panel (no tab bar) | Desktop only |
| 3 | Toast notification card with 12s countdown | Desktop only |
| 4 | Quick Reply — AI drafts replies to emails/messages | Ollama local |
| 5 | VoiceFlow — hold hotkey, speak, AI transcribes + drafts | 100% local (faster-whisper) |
| 6 | Onboarding wizard (connect accounts, no .env editing) | Local |
| 7 | Settings panel (accounts, focus hours, nudge intensity) | Local |
| 8 | Connector health monitoring | Local |

**Explicitly out of v1 scope (do not build, do not stub):**
- WhatsApp integration
- Mobile companion
- GNN behavior model (Markov is fine for v1)
- Full dashboard (localhost:7860) — the panel IS the product
- Multi-account Outlook (Google only for v1)
- Entity relation graph (v2)

---

## 4. Design Language

### Aesthetic Direction: Quiet Precision

The visual language is **refined utility** — like a high-end mechanical watch or
a surgeon's instrument tray. Every element has a clear purpose. Nothing decorates.
The dark palette is not "dark mode" — it's the natural environment for something
that lives at the edge of your screen all day.

Reference points: Linear's information density · Raycast's speed ·
the physical feel of a Leica camera interface.

### Color System

```css
:root {
  /* Backgrounds — layered depth through lightness */
  --bg-base:      #080808;   /* Electron window, deepest layer */
  --bg-surface:   #101010;   /* Panel, primary cards */
  --bg-raised:    #161616;   /* Secondary cards, input backgrounds */
  --bg-overlay:   #1C1C1C;   /* Dropdowns, tooltips */

  /* Borders */
  --border:       #222222;   /* Default border */
  --border-sub:   #181818;   /* Subtle internal dividers */
  --border-focus: #3D6FCC;   /* Focused input border */

  /* Text */
  --text-1:       #EBEBEB;   /* Primary — headings, important content */
  --text-2:       #7A7A7A;   /* Secondary — descriptions, meta */
  --text-3:       #3D3D3D;   /* Tertiary — timestamps, disabled */

  /* Accent — used only for meaning, never decoration */
  --blue:         #3D6FCC;   /* Primary action, info, focused */
  --blue-bg:      #0F1E3A;   /* Blue surface tint */
  --green:        #2E8B57;   /* Connected, success, focus state active */
  --green-bg:     #091A0F;   /* Green surface tint */
  --amber:        #B87333;   /* Warning, queued, low urgency */
  --amber-bg:     #241504;   /* Amber surface tint */
  --red:          #A63228;   /* Urgent, error, danger */
  --red-bg:       #200A08;   /* Red surface tint */

  /* Mascot states — used only on the mascot mark */
  --mascot-idle:    #1C1C1C; /* Barely visible — resting */
  --mascot-nudge:   #0F1E3A; /* Has something to say */
  --mascot-urgent:  #200A08; /* Urgent nudge pending */
  --mascot-listen:  #091A0F; /* VoiceFlow active — listening */
  --mascot-think:   #0F1E3A; /* AI is processing */
}
```

### Typography

```
Primary: DM Sans (clean, readable, slightly warmer than Inter)
Mono: IBM Plex Mono (metadata, paths, times)
Load via: @fontsource/dm-sans, @fontsource/ibm-plex-mono

Scale:
  10px / 500 — timestamps, all-caps labels (letter-spacing: 0.06em)
  11px / 400 — supporting text, badge labels
  12px / 400 — body copy, card descriptions
  13px / 500 — default UI text, card titles
  14px / 600 — section headers
  18px / 600 — mascot mode label (e.g. "Listening...")
  26px / 700 — onboarding display text only

Never use font-weight 300 — too light on dark backgrounds.
Letter-spacing: -0.015em on all text > 14px.
Line-height: 1.55 for body, 1.2 for single-line UI elements.
```

### Spacing (4px base unit)

```
2  →  8px   chip/badge internals
3  →  12px  tight gaps (icon + label)
4  →  16px  card padding, default gaps
5  →  20px  between sections
6  →  24px  major section breaks
8  →  32px  page margins, large gaps
12 →  48px  onboarding breathing room
```

### Borders and Radius

```
Width: 0.5px (default), 1px (active/focused only)
Never use 2px borders except the urgency left-accent on nudge cards.

Radius:
  3px — chips, small badges
  5px — buttons, inputs, small cards
  8px — cards, main panel surfaces
  12px — modals, larger overlays
  full — circular mascot mark, avatars
```

### Motion

```
All animation is purposeful. No decorative motion.

Timings:
  80ms  — instant feedback (button press visual)
  150ms — micro-state (toggle, switch)
  220ms — component appear/disappear
  280ms — panel expand/collapse
  400ms — mascot state transition (slow, deliberate)

Easing:
  ui:     cubic-bezier(0.4, 0, 0.2, 1)  — general UI
  enter:  cubic-bezier(0, 0, 0.2, 1)    — things arriving
  exit:   cubic-bezier(0.4, 0, 1, 1)    — things leaving

framer-motion variants (define in src/motion/variants.js and import everywhere):
  const cardExit   = { opacity: 0, height: 0, marginBottom: 0, transition: { duration: 0.18 } }
  const slideIn    = { x: [280, 0], opacity: [0, 1], transition: { duration: 0.22, ease: [0,0,0.2,1] } }
  const slideOut   = { x: [0, 280], transition: { duration: 0.15, ease: [0.4,0,1,1] } }
  const fadeIn     = { opacity: [0, 1], y: [6, 0], transition: { duration: 0.18 } }
  const mascotPulse = { scale: [1, 1.06, 1], transition: { duration: 0.4, ease: "easeInOut" } }
```

---

## 5. The Mascot System

The mascot replaces the tab bar entirely. It is the only persistent navigation element.

### What it is

A small geometric mark — a circle with an abstract "A" geometry inside, or a minimal
face-like composition (two dots + a subtle arc). The mascot has states that communicate
what ARIA is doing without text. It is the heartbeat of the app.

**The mascot is not cute or cartoon-like. It is minimal, abstract, precise.**
Think: a Braun clock face, not a Duolingo owl.

### Mascot States

```
idle:
  Background: var(--bg-raised)
  Mark color: var(--text-3)
  No animation
  Meaning: all clear, nothing pending

has_nudge:
  Background: var(--blue-bg)
  Mark color: var(--blue)
  Subtle pulse: scale 1 → 1.04 → 1 every 4s (not every second — not anxious)
  A small count badge appears: bottom-right, 14px circle, var(--amber-bg)/var(--amber)
  Meaning: there are pending nudges

urgent:
  Background: var(--red-bg)
  Mark color: var(--red)
  Pulse: scale 1 → 1.06 → 1 every 2.5s (faster = more urgent)
  Meaning: at least one nudge with score > 0.8

listening:
  Background: var(--green-bg)
  Mark color: var(--green)
  Breathe animation: opacity 0.6 → 1 → 0.6, 1.2s loop
  Meaning: VoiceFlow is recording
  This overrides all other states while active

thinking:
  Background: var(--blue-bg)
  Mark color: var(--blue)
  Rotation: subtle 0 → 360deg over 3s, loop
  Meaning: AI is processing (drafting a reply, parsing voice input)

error:
  Background: var(--red-bg)
  Mark color: var(--red)
  No animation — static
  An X mark overlaid (not the standard mascot geometry)
  Meaning: backend is down or a connector has failed
```

### Mascot Dimensions

```
Collapsed strip width: 48px
Mascot mark: 30px × 30px, centered in strip
Count badge: 14px circle, overlaid bottom-right of mascot mark
Status dots: 4px dots, 8px below mascot, one per connector
  - Stacked vertically if > 1 connector
  - green = ok, amber = warning, red = error
```

### Interaction

```
Single click on mascot (or anywhere on the 48px strip):
  → expand panel to 310px
  → panel slides in from right (slideIn motion variant)

Click outside panel:
  → does NOT auto-close (user manages this intentionally)

Click the ← collapse button inside panel:
  → panel collapses back to 48px strip

Right-click on mascot (or long-press):
  → small context menu (no frame, custom):
    "Open ARIA"      → expand panel
    "VoiceFlow"      → start voice recording immediately
    "Snooze all 1h"  → suppress all nudges for 1 hour
    "Settings"       → expand panel to settings section
    "Quit ARIA"      → app.quit()
```

---

## 6. Window Architecture

### Three Electron Windows

```
┌─── Electron Main Process ───────────────────────────────┐
│                                                          │
│  panelWindow         toastWindow        onboardWindow   │
│  (always-on-top)     (floating)         (modal, once)   │
│  48px collapsed      300px wide         380px × 560px   │
│  310px expanded      ~130px tall                        │
│                                                          │
│  IPC channels ←──────────────────────────────────────   │
│  panel:expand/collapse/toggle                           │
│  toast:show/hide                                        │
│  voice:start/stop/result                                │
│  backend:status                                         │
│  nudge:new/clear                                        │
└──────────────────────────────────────────────────────────┘
            │
            ▼ child_process.spawn
┌─── Python Daemon (localhost:8742) ──────────────────────┐
│  FastAPI · APScheduler · SQLite · ChromaDB              │
│  Ollama (localhost:11434) · faster-whisper (local)      │
│  ActivityWatch (localhost:5600)                         │
└──────────────────────────────────────────────────────────┘
```

### Panel Window Config

```javascript
// electron/main.js
const { screen } = require('electron')
const display = screen.getPrimaryDisplay()
const { width: sw, height: sh } = display.workAreaSize

const panelWindow = new BrowserWindow({
  width: 48,
  height: sh,
  x: sw - 48,
  y: 0,
  alwaysOnTop: true,
  frame: false,
  transparent: true,
  resizable: false,
  skipTaskbar: true,
  hasShadow: false,
  focusable: true,
  type: 'toolbar',             // keeps it above most windows on Windows
  webPreferences: {
    preload: path.join(__dirname, 'preload.js'),
    contextIsolation: true,
    nodeIntegration: false,
    devTools: !app.isPackaged,
  }
})
panelWindow.setIgnoreMouseEvents(false)

// Expand
ipcMain.on('panel:expand', () => {
  panelWindow.setBounds({ x: sw - 310, y: 0, width: 310, height: sh }, false)
})

// Collapse
ipcMain.on('panel:collapse', () => {
  panelWindow.setBounds({ x: sw - 48, y: 0, width: 48, height: sh }, false)
})

// When fullscreen app is detected — hide panel entirely
powerMonitor.on('lock-screen', () => panelWindow.hide())
// Restore on unlock
powerMonitor.on('unlock-screen', () => panelWindow.show())
```

### Toast Window Config

```javascript
const toastWindow = new BrowserWindow({
  width: 300,
  height: 1,                   // starts at 1px (hidden)
  x: sw - 316,
  y: sh - 180,                 // above taskbar
  alwaysOnTop: true,
  level: 'floating',
  frame: false,
  transparent: true,
  resizable: false,
  skipTaskbar: true,
  focusable: false,            // critical: must not steal focus
  hasShadow: false,
})

ipcMain.on('toast:show', (e, nudge) => {
  toastWindow.setSize(300, 130, false)
  toastWindow.showInactive()   // show without stealing focus
  toastWindow.webContents.send('toast:data', nudge)
})

ipcMain.on('toast:hide', () => {
  toastWindow.hide()
  toastWindow.setSize(300, 1, false)
})
```

### Preload — Full IPC Surface

```javascript
// electron/preload.js
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('aria', {
  // Panel
  panel: {
    expand:   () => ipcRenderer.send('panel:expand'),
    collapse: () => ipcRenderer.send('panel:collapse'),
    toggle:   () => ipcRenderer.send('panel:toggle'),
  },
  // Toast
  toast: {
    hide: () => ipcRenderer.send('toast:hide'),
  },
  // Voice
  voice: {
    start:  () => ipcRenderer.send('voice:start'),
    stop:   () => ipcRenderer.send('voice:stop'),
    onResult: (cb) => ipcRenderer.on('voice:result', (_, data) => cb(data)),
  },
  // System
  system: {
    openExternal: (url) => ipcRenderer.send('system:openExternal', url),
    openFolder:   ()    => ipcRenderer.invoke('system:openFolder'),
    platform:     process.platform,
    version:      app?.getVersion?.() || '0.1.0',
  },
  // Backend API proxy (auto-injects auth token)
  api: {
    get:    (path)        => ipcRenderer.invoke('api:get', path),
    post:   (path, body)  => ipcRenderer.invoke('api:post', path, body),
    patch:  (path, body)  => ipcRenderer.invoke('api:patch', path, body),
    delete: (path)        => ipcRenderer.invoke('api:delete', path),
  },
  // Events from main to renderer
  on: (channel, cb) => {
    const allowed = ['nudge:new','nudge:clear','backend:status',
                     'toast:data','voice:result','connector:health']
    if (allowed.includes(channel)) {
      ipcRenderer.on(channel, (_, ...args) => cb(...args))
    }
  },
  off: (channel) => ipcRenderer.removeAllListeners(channel),
})
```

### Backend Spawn + Health

```javascript
// electron/main.js — startup sequence
const { spawn } = require('child_process')
let backendProcess = null

async function startBackend() {
  const backendPath = app.isPackaged
    ? path.join(process.resourcesPath, 'backend')
    : path.join(__dirname, '../../aria-backend')

  backendProcess = spawn('python', ['main.py'], {
    cwd: backendPath,
    env: { ...process.env },
    windowsHide: true,
  })

  backendProcess.stderr.on('data', (d) => console.error('[backend]', d.toString()))
  backendProcess.on('exit', (code) => {
    console.log('[backend] exited with code', code)
    panelWindow?.webContents.send('backend:status', 'error')
  })

  // Poll until healthy
  let attempts = 0
  const poll = setInterval(async () => {
    try {
      const r = await fetch('http://localhost:8742/health')
      if (r.ok) {
        clearInterval(poll)
        panelWindow?.webContents.send('backend:status', 'ready')
      }
    } catch {}
    if (++attempts > 30) {   // 15s timeout
      clearInterval(poll)
      panelWindow?.webContents.send('backend:status', 'error')
    }
  }, 500)
}

app.whenReady().then(async () => {
  createPanelWindow()
  createToastWindow()
  await startBackend()
})

app.on('before-quit', () => {
  if (backendProcess) {
    backendProcess.kill('SIGTERM')
    setTimeout(() => backendProcess?.kill('SIGKILL'), 3000)
  }
})
```

### Global Hotkeys

```javascript
// Register after app ready
const { globalShortcut } = require('electron')

// VoiceFlow: Win+Shift+Space (Windows) / Cmd+Shift+Space (Mac)
globalShortcut.register('CommandOrControl+Shift+Space', () => {
  ipcRenderer is not available here — use IPC to panel window
  panelWindow.webContents.send('voice:trigger')
})

// Quick expand: Win+Shift+A
globalShortcut.register('CommandOrControl+Shift+A', () => {
  panelWindow.webContents.send('panel:toggle')
})

app.on('will-quit', () => globalShortcut.unregisterAll())
```

---

## 7. Side Panel — Full Specification

### Layout Philosophy

No tabs. The panel has a single scrollable surface with contextual sections.
Sections appear, disappear, and reorder based on what's happening right now.
The mascot is the only persistent navigation anchor.

```
┌─ 310px expanded ──────────────────┐
│  ┌─ Header (52px) ──────────────┐  │
│  │  [mascot 30px]  ARIA  [←][⤢] │  │
│  └───────────────────────────── ┘  │
│                                    │
│  ┌─ Context bar (conditional) ──┐  │
│  │  [focus state / in meeting]  │  │
│  └──────────────────────────────┘  │
│                                    │
│  ┌─ Nudges section ─────────────┐  │
│  │  [nudge card]                │  │
│  │  [nudge card]                │  │
│  └──────────────────────────────┘  │
│                                    │
│  ┌─ Quick actions bar ──────────┐  │
│  │  [🎙 Voice] [✏ Compose] [+] │  │
│  └──────────────────────────────┘  │
│                                    │
│  ┌─ Coming up (calendar) ───────┐  │
│  │  [timeline compact view]     │  │
│  └──────────────────────────────┘  │
│                                    │
│  ┌─ Patterns (collapses) ───────┐  │
│  └──────────────────────────────┘  │
│                                    │
│  ┌─ Settings (collapses) ───────┐  │
│  └──────────────────────────────┘  │
└────────────────────────────────────┘
```

### Panel Header (always visible when expanded)

```
Height: 52px
Background: var(--bg-surface)
Border-bottom: 0.5px solid var(--border-sub)
Padding: 0 14px
Display: flex, align-items center, gap 8px

Left:
  Mascot mark — 30px circle, current state (see Mascot System)
  "ARIA" wordmark — DM Sans 13px/600, var(--text-1)

Right:
  Collapse button:
    Icon: ChevronRight (Lucide), 15px, var(--text-3)
    On hover: var(--text-2), background var(--bg-raised), border-radius 4px
    On click: window.aria.panel.collapse()
  
  Open full view button:
    Icon: ExternalLink (Lucide), 15px, var(--text-3)
    On hover: var(--text-2)
    On click: window.aria.system.openExternal('http://localhost:8742/dashboard')
    This is OPTIONAL — full dashboard is v2 scope
```

### Context Bar (conditional — shown only when relevant)

```
Shown when workload_state is non-normal.
Data: GET /api/context/current

deep_focus:
  Background: var(--green-bg)
  Border: 0.5px solid var(--green) at 20% opacity
  Border-radius: 5px
  Padding: 8px 12px
  Margin: 12px 14px 0
  Content:
    Left: 6px circle, var(--green), slow pulse (2s period)
    Text: "Focus block · {N}min left" — 12px/500, var(--green)

in_meeting:
  Background: var(--blue-bg)
  Dot: var(--blue), no pulse
  Text: "In meeting · nudges paused" — var(--blue)

overloaded:
  Background: var(--amber-bg)
  Dot: var(--amber), no pulse
  Text: "Heavy day · {N} meetings remaining" — var(--amber)

Data refresh: every 60s via polling
```

### Nudges Section

```
Section header:
  "NOW" — 10px/500 DM Sans, var(--text-3), letter-spacing 0.08em
  Margin: 16px 14px 8px

If no pending nudges:
  No section header
  Single muted text: "All clear." — 12px, var(--text-3), padding 12px 14px

Nudge card:
  Container:
    Margin: 0 14px 6px
    Background: var(--bg-surface)
    Border: 0.5px solid var(--border)
    Border-left: 2px solid [urgency color]
    Border-radius: 0 5px 5px 0
    Padding: 11px 12px

  Urgency colors for left border:
    urgent: var(--red)
    queued: var(--blue)
    low:    var(--border)   ← almost invisible, intentional

  Content:
    Row 1: title + chip (flex, space-between)
      Title: 13px/500, var(--text-1)
      Chip: 10px/500, 3px radius, see chip spec

    Row 2 (margin-top: 4px):
      Reason: 12px/400, var(--text-2), max 2 lines, line-height 1.5

    Row 3 (margin-top: 10px):
      Action buttons — flex row, gap 6px

Action buttons per nudge:
  Primary: label is contextual (see table below), sm primary button
  "Snooze" → opens snooze picker (15m / 30m / 1h / tomorrow)
  "✕" → dismiss — icon only, 14px, var(--text-3), hover var(--red)

Primary action labels by nudge type:
  prep_reminder     → "Start prep"
  email_reply       → "Draft reply"
  task_overdue      → "Open task"
  meeting_brief     → "View brief"
  focus_end_soon    → "Extend focus"
  default           → "Open"

"Draft reply" action:
  → Does NOT open external email client
  → Opens Quick Reply composer inside the panel (see Section 9)
  → This is the key differentiator from all other assistants

Card exit animation:
  height: 0, opacity: 0, marginBottom: 0
  Duration: 180ms
  framer-motion AnimatePresence + layout prop
```

### Quick Actions Bar

```
Always visible when panel is expanded, below nudges section.

Container:
  Margin: 16px 14px 0
  Background: var(--bg-raised)
  Border: 0.5px solid var(--border)
  Border-radius: 5px
  Padding: 8px 10px
  Display: flex, gap 6px

Buttons (3):
  1. Voice button
     Icon: Mic (Lucide), 14px
     Label: "Voice" — 11px/500
     State: default (idle), active (listening — green, pulse)
     On click: window.aria.voice.start()
     Shortcut hint: "⌘⇧Space" — 10px, var(--text-3), margin-left auto

  2. Compose button
     Icon: Edit3 (Lucide), 14px
     Label: "Compose"
     On click: opens compose mode (Quick Reply with no pre-fill)

  3. Add button
     Icon: Plus (Lucide), 14px
     Label: "Note/Event"
     On click: opens a two-option contextual menu:
       "Add note" → compose mode with note pre-selection
       "Create event" → compose mode with event pre-selection

Button style (each):
  Height: 32px, padding 0 10px
  Background: transparent
  Border: 0.5px solid var(--border)
  Border-radius: 5px
  Color (icon + label): var(--text-2)
  Font: 11px/500
  On hover: background var(--bg-overlay), color var(--text-1)
  Active voice: background var(--green-bg), color var(--green), border-color var(--green)
```

### Coming Up Section (Calendar)

```
Section header: "COMING UP" — 10px, var(--text-3), letter-spacing 0.08em
Margin-top: 20px

Compact timeline — 3 items max (not a full 6h view — this is a glance, not a calendar)

Each item:
  Display: flex, gap 10px, align-items center
  Padding: 7px 14px
  Border-bottom: 0.5px solid var(--border-sub)

  Time: IBM Plex Mono 11px, var(--text-3), width 38px flex-shrink 0
  Title: DM Sans 12px/500, var(--text-1), flex 1, truncate
  Type dot: 6px circle, color by type (blue/green/amber/gray)

  No interactive actions here — tap to open calendar if needed

"+ 2 more" link if > 3 events:
  11px, var(--text-3), margin: 4px 14px
  On click: expand to show all (max 8)

Data: GET /api/calendar/lookahead?hours=6
Refresh: every 5 minutes
```

### Patterns Section (Collapsed by Default)

```
Collapsible section, collapsed by default.
Header: "YOUR RHYTHMS" with ChevronDown/Up toggle icon

When expanded (same panel, scroll down):
  Day selector: compact 7-button row (Mon–Sun), 24px height each button
  Rhythm bars: 8 horizontal mini-bars for time slots (not vertical bars)
    Height: 4px each, full width, margin-bottom 8px
    Label: time + weight label (IBM Plex Mono 10px)
    Color: green > 0.7, amber 0.4–0.7, gray < 0.4
  
  Data note: "Calibrated from {N} days. Updates nightly."
    11px, var(--text-3)
```

### Settings Section (Collapsed by Default)

```
Collapsible section, collapsed by default.
Header: "SETTINGS" with Gear icon + ChevronDown/Up

When expanded:
  Subsections (inline, not separate pages):

  Accounts:
    List: each account as a single row (avatar + email + status dot + remove)
    "Add account" button: sm secondary, full width

  Data sources:
    Notes folder: path (mono 11px) + "Change" button
    ActivityWatch: status + install link if missing

  Behaviour:
    Focus hours: two compact time inputs (start/end) in one row
    Nudge intensity: three-stop toggle (Low / Med / High) — not a slider
    Silent weekends: switch

  VoiceFlow:
    Toggle: "Enable voice input" — switch
    Model: shows which Whisper model is loaded (tiny / base / small)
      Note: "tiny = fastest, small = more accurate"
    Hotkey: shows current hotkey, click to rebind

  About:
    Version · Last sync · LLM: Ollama/model name
```

---

## 8. Toast Nudge Card

Appears even when panel is collapsed. Independent Electron window.

### Visual Spec

```
Window: 300px wide, 130px tall
Transparent Electron window
Box-shadow: 0 10px 40px rgba(0,0,0,0.65), 0 2px 10px rgba(0,0,0,0.4)

Card:
  Background: var(--bg-surface)
  Border: 0.5px solid var(--border)
  Border-radius: 8px
  Padding: 13px 14px
  Margin: 0 (window border = card border)

Row 1:
  Left: "ARIA" — 10px/600, var(--blue), letter-spacing 0.06em
  Right: nudge urgency chip + dismiss X (14px, var(--text-3))

Row 2 (margin-top: 8px):
  Progress bar
  Height: 1.5px
  Background: var(--border)
  Fill: var(--blue) → drains to 0% over 12 seconds
  framer-motion: initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} origin="left"
  duration: 12s, ease: "linear"

Row 3 (margin-top: 8px):
  Title: 13px/500, var(--text-1), single line, truncate

Row 4 (margin-top: 4px):
  Reason: 11px/400, var(--text-2), 2 lines max

Row 5 (margin-top: 10px):
  3 buttons:
    Primary action: sm primary
    "Snooze": sm secondary
    "✕": icon-only dismiss
```

### Toast Behavior

```
On progress bar completion (12s):
  POST /api/nudges/{id}/ignore
  Window hides (slideOut animation)

On any button click:
  Cancel animation
  Fire action
  Window hides after 300ms (slideOut)

Suppression (check before calling toast:show):
  const shouldSuppress = () => {
    if (powerMonitor.getSystemIdleState(60) === 'active' && isFullscreen()) return true
    if (lastToastTime && Date.now() - lastToastTime < 45 * 60 * 1000) return true
    if (isMicrophoneActive()) return true
    return false
  }

  isFullscreen(): screen.getAllDisplays().some(d => /* check foreground window fills display */)
  isMicrophoneActive(): requires Windows media API or a simple PowerShell check

Queue: array in main.js. Max depth 3. Oldest dropped if full.
Inter-toast gap: 800ms after previous hide.
```

---

## 9. Quick Reply System

This is a core differentiator. AI drafts. You review. You send. One click.

### Trigger Points

```
1. Nudge card "Draft reply" button → reply to specific email
2. Quick actions bar "Compose" button → blank compose
3. VoiceFlow result → reply pre-filled with voice content
```

### Compose Mode

When triggered, the panel's main content area transitions to a compose view.
This is NOT a modal. The panel itself becomes the composer.

```
Transition:
  Nudge list fades out (opacity: 0, 150ms)
  Compose view fades in (opacity: 0→1, y: 8→0, 200ms)

Compose view layout:

Header:
  Back arrow (ChevronLeft, 15px) — exits compose, returns to nudge view
  Title: "Draft reply" / "New message" / "New note" / "New event" — 13px/500
  Type selector: 3 icon buttons (Mail / Note / Calendar)
    Active type has var(--blue) underline

Context card (if replying to email):
  Background: var(--bg-raised)
  Border-radius: 5px
  Padding: 8px 10px
  Content: "Re: {subject}" — 11px mono, var(--text-2)
          "From: {sender}" — 11px, var(--text-3)
  Collapsed by default (click to expand and see original)

AI draft area:
  Textarea:
    Background: var(--bg-raised)
    Border: 0.5px solid var(--border)
    Border-radius: 5px
    Padding: 10px 12px
    Min-height: 80px
    Max-height: 160px (scroll within)
    Font: DM Sans 12px/400, var(--text-1)
    Resize: none
    Placeholder: "Generating draft..." (shown while loading)

  Loading state:
    While POST /api/compose/draft is in flight:
    Three dots animation in textarea (custom, not spinner)
    Mascot enters "thinking" state

  On draft received:
    Text streams in word-by-word (simulate streaming with setTimeout)
    Cursor visible at end

  Human edit:
    User can freely edit the textarea before sending
    Character count: IBM Plex Mono 10px, var(--text-3), bottom-right of textarea

To/Subject row (for email):
  "To:" input + "Subject:" — compact, single line each
  Pre-filled from nudge context (locked if reply, editable if new)

Send bar (pinned to bottom of compose view):
  Display: flex, justify-content space-between, align-items center
  Background: var(--bg-surface)
  Border-top: 0.5px solid var(--border-sub)
  Padding: 10px 14px

  Left: account selector (avatar + email, 11px)
    Dropdown if multiple accounts connected

  Right:
    "Discard" — 12px link, var(--text-3), hover var(--red)
    "Send →" — sm primary button
      On send: POST /api/actions/send_email or save_note or create_event
      Loading state: button spins, disabled
      On success: success toast inline ("Sent"), return to nudge view
      On error: error message below send bar, button returns to normal
```

### Backend: Draft Generation

```python
# In api_main.py
POST /api/compose/draft
Body: {
  type: "reply" | "note" | "event",
  context: {
    original_subject?: str,
    original_body?: str,
    sender_name?: str,
    thread_summary?: str,  # last 2-3 messages summarized by Ollama
    nudge_reason?: str,
    voice_transcript?: str,  # if triggered by VoiceFlow
  }
}
Response: { draft: str, to?: str, subject?: str }

# Generation logic (suggestion_gen.py additions):
def generate_reply_draft(context: dict) -> str:
    system = """You are a professional assistant drafting a reply on behalf of the user.
    Be concise, direct, and natural. Match the tone of the original message.
    2-4 sentences maximum unless the context requires more.
    Write the reply body only — no subject line, no salutation unless clearly needed."""

    user_prompt = build_reply_prompt(context)

    # Try Ollama first (always)
    try:
        return call_ollama(system, user_prompt, model="llama3.2")
    except:
        pass

    # OpenRouter fallback (sends minimal context only)
    try:
        return call_openrouter(system, user_prompt)
    except:
        pass

    # Last resort template
    return f"Thanks for your message. I'll get back to you shortly."
```

---

## 10. VoiceFlow — Local Voice Input

Local voice transcription using `faster-whisper`. Nothing sent to the internet.

### How it works

```
1. User presses Cmd+Shift+Space (or clicks Voice button in panel)
2. Mascot enters "listening" state
3. faster-whisper starts recording from default microphone
4. User speaks (up to 30 seconds, or until hotkey pressed again)
5. faster-whisper transcribes locally (~0.5-2s depending on model)
6. Transcribed text sent to Ollama for intent parsing:
   - "Reply to Priya: thanks for the update, I'll review it today" → reply intent
   - "Note: follow up with design team about loading states" → note intent
   - "Schedule meeting with Dev team Friday at 3pm" → event intent
   - Anything else → opens compose with transcription as body
7. Panel switches to appropriate compose mode, pre-filled with AI draft
8. User reviews and sends/saves
```

### Python Backend — faster-whisper Integration

```python
# Install: pip install faster-whisper sounddevice numpy
# requirements.txt additions:
# faster-whisper==1.0.3
# sounddevice==0.4.6
# numpy==1.26.0

# engine/voice.py
from faster_whisper import WhisperModel
import sounddevice as sd
import numpy as np
import queue
import threading

class VoiceEngine:
    def __init__(self):
        # Load model once on startup — do not reload on each recording
        # Model options: tiny (39MB), base (74MB), small (244MB)
        # tiny: fast, decent accuracy. small: slower, better for accented speech.
        # Load tiny by default, allow user to switch in settings.
        model_size = db.get_setting("whisper_model") or "tiny"
        self.model = WhisperModel(model_size, device="cpu", compute_type="int8")
        self.is_recording = False
        self.audio_queue = queue.Queue()

    def start_recording(self):
        self.is_recording = True
        self.frames = []
        self.stream = sd.InputStream(
            samplerate=16000,
            channels=1,
            dtype='float32',
            callback=self._audio_callback
        )
        self.stream.start()

    def _audio_callback(self, indata, frames, time, status):
        if self.is_recording:
            self.frames.append(indata.copy())

    def stop_and_transcribe(self) -> str:
        self.is_recording = False
        self.stream.stop()
        self.stream.close()

        if not self.frames:
            return ""

        audio = np.concatenate(self.frames, axis=0).flatten()
        segments, _ = self.model.transcribe(audio, language="en", vad_filter=True)
        text = " ".join(s.text.strip() for s in segments)
        return text.strip()

# voice_engine = VoiceEngine()  # singleton, instantiated in main.py
```

### API Endpoints for Voice

```python
# In api_main.py:

POST /api/voice/start
  → voice_engine.start_recording()
  → { status: "recording" }

POST /api/voice/stop
  → text = voice_engine.stop_and_transcribe()
  → intent = parse_voice_intent(text)  # calls Ollama
  → {
       transcript: str,
       intent: "reply" | "note" | "event" | "free",
       context: { ... parsed fields ... }
     }

# parse_voice_intent via Ollama:
def parse_voice_intent(text: str) -> dict:
    prompt = f"""Classify this voice input and extract structured data.
    Input: "{text}"

    Respond with JSON only:
    {{
      "intent": "reply" | "note" | "event" | "free",
      "target_person": null or name string (for reply),
      "content": the core message content,
      "event_date": null or natural date string (for event),
      "event_time": null or time string (for event)
    }}"""
    return json.loads(call_ollama_json(prompt))
```

### Frontend — Voice State Machine

```javascript
// In panel: useVoiceStore (Zustand)
{
  state: 'idle' | 'listening' | 'processing' | 'ready',
  transcript: string,
  intent: object | null,

  startListening: async () => {
    set({ state: 'listening' })
    window.aria.voice.start()
    // Update mascot to listening state via store
  },

  stopListening: async () => {
    set({ state: 'processing' })
    const result = await window.aria.api.post('/api/voice/stop')
    set({ state: 'ready', transcript: result.transcript, intent: result.intent })
    // Mascot → thinking state while processing
    // Then route to appropriate compose mode
  }
}
```

### Visual Feedback During Recording

```
Mascot: enters listening state (green, breathing animation)

In the Quick Actions bar:
  Voice button: background var(--green-bg), color var(--green)
  Pulsing ring around Voice button: 1px border, var(--green) at 40% opacity,
    scale 1 → 1.4 → 1, 1.2s loop (framer-motion)

Recording duration indicator:
  Small text below Voice button: "0:04" counting up
  IBM Plex Mono 10px, var(--green)
  Max recording: 30s (auto-stops + processes)

On stop → processing:
  Button text changes to "Processing..."
  Mascot → thinking state (rotation)
  Duration indicator disappears

On result:
  Smooth transition to compose mode with intent-appropriate pre-fill
```

---

## 11. Onboarding

Triggered first time `is_configured` is false. Uses a separate 380×560 Electron window.

### Window Config

```javascript
const onboardWindow = new BrowserWindow({
  width: 380,
  height: 560,
  frame: false,
  transparent: false,
  resizable: false,
  center: true,
  alwaysOnTop: false,   // onboarding is a normal window
  backgroundColor: '#080808',
  webPreferences: { preload: ..., contextIsolation: true }
})
```

### Step Design

```
Progress: 5 small dots at top-center
  Incomplete: 4px circle, var(--border)
  Complete: 4px circle, var(--green)
  Current: 6px circle, var(--blue)
  Transition: 200ms

Content area: max-width 300px, centered, padding 32px 40px

All primary buttons: full width, 38px height, border-radius 5px
All step text:
  Title: DM Sans 18px/600, var(--text-1), margin-bottom 8px
  Body: DM Sans 13px/400, var(--text-2), line-height 1.6
```

### Step 1: Welcome

```
Logo mark: 40px, centered, margin-bottom 24px
Title: "Meet ARIA."
Body: "A quiet assistant that learns your patterns and gets ahead of you.
      No chatbots. No prompts. Just the right nudge at the right time."

Button: "Get started →" (primary)

Fine print (bottom, 11px, var(--text-3)):
"Runs entirely on your device. Nothing leaves unless you send it."
```

### Step 2: Connect Google

```
Title: "Connect your calendar"
Body: "ARIA reads your events and email to understand your day.
      OAuth is the same connection any calendar app uses."

Button: "Connect Google →"
  → POST /api/accounts/google/start → { auth_url }
  → window.aria.system.openExternal(auth_url)
  → Poll GET /api/accounts/google/status every 2s
  → On connected: button becomes a green checkmark row showing email address
  → Auto-advance after 1.5s

Skip: "Skip — I'll add this later" (11px link, var(--text-3))
```

### Step 3: Notes Folder

```
Title: "Where are your notes?"
Body: "Any folder with text files — Obsidian, plain markdown, anything."

Folder picker button: secondary, "Choose folder"
  → window.aria.system.openFolder() → Electron dialog
  → On select: show path in IBM Plex Mono 11px below button

Skip: "I don't keep notes / Skip"
```

### Step 4: Focus Time

```
Title: "When should ARIA go quiet?"
Body: "During these hours, only urgent nudges will appear."

Two time inputs side by side:
  "From" [09:00] "To" [12:00]
  HeroUI TimeInput or plain HTML time type — whichever renders cleanly

Button: "Set hours →"
```

### Step 5: VoiceFlow Setup

```
Title: "Try speaking to ARIA."
Body: "Hold Cmd+Shift+Space and speak a note or task.
      Transcription runs locally — never sent to any server."

Visual: Mic icon, 32px, var(--green)
Big button: "Test voice input" (starts 5-second recording)
  → On result: shows transcript in a small gray box below
  → Confirm it worked: "That worked — let's start"

Skip: "Skip voice for now"
```

### Step 6: Done

```
Logo mark: 30px, var(--green), centered
Title: "ARIA is learning."
Body: "It takes a few days to learn your patterns.
      In the meantime, ARIA will surface suggestions based on your calendar."

Status pill: "Day 1 of 7 — Watching quietly" (amber chip)

Button: "Open ARIA" → close onboarding window, panel appears

Fine print: "Right-click the strip to access settings anytime."
```

---

## 12. Local-First Processing Rules

These rules must be enforced throughout the codebase. No exceptions in v1.

### Rule 1: Ollama is primary, always

```python
# engine/suggestion_gen.py
LLM_PRIORITY = ['ollama', 'openrouter', 'template']

def call_llm(system: str, prompt: str) -> str:
    for provider in LLM_PRIORITY:
        try:
            if provider == 'ollama':
                return call_ollama(system, prompt)
            elif provider == 'openrouter':
                # ONLY send anonymized context — no email bodies, no real names
                return call_openrouter(system, sanitize_for_cloud(prompt))
            elif provider == 'template':
                return build_template_nudge(prompt)
        except Exception as e:
            log.warning(f"[llm] {provider} failed: {e}, trying next")
    raise RuntimeError("All LLM providers failed")

def sanitize_for_cloud(prompt: str) -> str:
    # Remove email addresses, proper nouns, file paths
    # Replace with placeholders: "the person", "the task", "the document"
    # This runs only if Ollama fails — OpenRouter sees nothing personal
    return redact_pii(prompt)
```

### Rule 2: Whisper transcription is 100% local

```python
# No cloud fallback for voice. If faster-whisper fails, surface an error.
# Never send audio data or transcripts to any external service.
```

### Rule 3: Raw email/note content never leaves the device

```python
# Only embeddings (float vectors) and structured metadata (title, date, type)
# are stored in ChromaDB. Full content stays in SQLite episodic store.
# ChromaDB is local (./aria_memory/ folder).
```

### Rule 4: What IS allowed to go to the internet

```
Allowed (user-initiated, with their explicit action):
  - OAuth2 to Google/Microsoft to fetch calendar/email tokens
  - Sending an email reply (user presses Send)
  - Creating a calendar event (user presses Create)

Allowed (ARIA-initiated, only if Ollama is down):
  - OpenRouter API call for nudge text (sanitized context only, no PII)

Never allowed (even if user requests):
  - Raw email content to any external service
  - Audio recordings or transcripts to any external service
  - ActivityWatch data to any external service
  - Note content to any external service
```

---

## 13. Backend API Contract

### Authentication (all endpoints except /health)

```
Header: X-ARIA-Token: {secret}
Secret: generated on first run via secrets.token_hex(32), stored in SQLite
Electron's api proxy (preload.js ipcMain handler) auto-injects this
```

### System Endpoints

```
GET  /health
  Response: {
    status: "ok" | "degraded" | "error",
    backend_version: str,
    ollama_available: bool,
    whisper_loaded: bool,
    connectors: [{ name: str, status: "ok"|"error"|"down", last_sync: iso_timestamp }]
  }

GET  /api/setup/status
  Response: { is_configured: bool, days_of_data: int, accounts_connected: int }

POST /api/setup/complete   body: {}
  Response: { success: true }
```

### Context + Nudges

```
GET  /api/context/current
  Response: {
    workload_state: "deep_focus" | "in_meeting" | "overloaded" | "normal",
    focus_remaining_minutes: int | null,
    meeting_in_minutes: int | null,
    open_tasks_count: int,
    predicted_next_activity: str
  }

GET  /api/nudges/pending
  Response: {
    nudges: [{
      id: str,
      title: str,
      reason: str,
      urgency: "urgent" | "queued" | "low",
      score: float (0-1),
      nudge_type: str,
      primary_action_label: str,
      primary_action_type: "draft_reply" | "open_task" | "open_url" | "create_event",
      entity_name: str | null,
      context: { email_id?: str, task_id?: str, event_id?: str }
    }]
  }

GET  /api/nudges/today?status=resolved
  Response: { nudges: [...same + outcome: str] }

POST /api/nudges/{id}/accept      body: {}
POST /api/nudges/{id}/snooze      body: { minutes: 15 | 30 | 60 | 1440 }
POST /api/nudges/{id}/dismiss     body: {}
POST /api/nudges/{id}/ignore      body: {}  (toast auto-dismiss)
```

### Calendar

```
GET  /api/calendar/lookahead?hours=6
  Response: {
    events: [{
      id: str,
      title: str,
      start_time: iso_timestamp,
      end_time: iso_timestamp,
      duration_minutes: int,
      type: "meeting" | "focus" | "deadline" | "personal",
      attendees_count: int
    }]
  }
```

### Patterns

```
GET  /api/patterns/rhythm?day=Tuesday
  Response: {
    slots: [{ time: str, weight: float, label: str }],
    best_focus_time: str,
    nudge_accuracy_this_week: float,
    days_of_data: int,
    is_calibrated: bool  (true if >= 7 days)
  }
```

### Voice

```
POST /api/voice/start    body: {}
  Response: { status: "recording" }

POST /api/voice/stop     body: {}
  Response: {
    transcript: str,
    intent: "reply" | "note" | "event" | "free",
    context: {
      target_person: str | null,
      content: str,
      event_date: str | null,
      event_time: str | null
    }
  }
```

### Compose + Actions

```
POST /api/compose/draft
  Body: {
    type: "reply" | "note" | "event" | "free",
    context: {
      original_subject: str?,
      original_body_summary: str?,  (summarized, not raw)
      sender_name: str?,
      nudge_reason: str?,
      voice_transcript: str?
    }
  }
  Response: { draft: str, to: str?, subject: str? }

POST /api/actions/send_email
  Body: { account_id: str, to: str, subject: str, body: str }
  Response: { success: bool, message_id: str? }

POST /api/actions/add_note
  Body: { content: str, title: str? }
  Response: { success: bool, file_path: str }

POST /api/actions/create_event
  Body: { title: str, date: str, time: str, duration_minutes: int, account_id: str }
  Response: { success: bool, event_id: str? }
```

### Settings + Accounts

```
GET   /api/settings
PATCH /api/settings
  Patchable fields: {
    focus_start: "HH:MM",
    focus_end: "HH:MM",
    nudge_intensity: "low" | "medium" | "high",
    silent_weekends: bool,
    eod_summary: bool,
    eod_time: "HH:MM",
    whisper_model: "tiny" | "base" | "small",
    start_on_login: bool,
    notes_folder_path: str
  }

GET    /api/accounts
POST   /api/accounts/google/start   → { auth_url: str }
GET    /api/accounts/google/status  → { status: "pending"|"connected", email: str? }
DELETE /api/accounts/{id}

GET    /api/memory/stats
  Response: { events_count: int, facts_count: int, entities_count: int }

POST   /api/memory/clear   body: { confirm: "CLEAR_ALL" }
```

---

## 14. State Management

### Zustand Stores

```javascript
// src/stores/app.store.js
{
  backendStatus: 'starting' | 'ready' | 'error',
  isConfigured: bool,
  isPanelExpanded: bool,
  activeSection: 'main' | 'compose' | 'settings',  // no tabs — section names

  // Actions
  setBackendStatus: (s) => ...,
  expand: () => { set({ isPanelExpanded: true }); window.aria.panel.expand() },
  collapse: () => { set({ isPanelExpanded: false }); window.aria.panel.collapse() },
  goToCompose: (type, context) => set({ activeSection: 'compose', composeContext: { type, context } }),
  goToMain: () => set({ activeSection: 'main' }),
}

// src/stores/nudge.store.js
{
  pending: Nudge[],
  resolved: Nudge[],
  toastQueue: Nudge[],
  activeToast: Nudge | null,

  fetchPending: async () => {
    const data = await window.aria.api.get('/api/nudges/pending')
    set({ pending: data.nudges })
  },
  accept: async (id) => { ... },
  snooze: async (id, minutes) => { ... },
  dismiss: async (id) => { ... },
  ignore: async (id) => { ... },
}

// src/stores/context.store.js
{
  workloadState: string,
  focusRemainingMinutes: number | null,
  meetingInMinutes: number | null,

  refresh: async () => {
    const data = await window.aria.api.get('/api/context/current')
    set(data)
  }
}

// src/stores/voice.store.js
{
  state: 'idle' | 'listening' | 'processing' | 'ready' | 'error',
  transcript: string,
  intent: object | null,
  recordingSeconds: number,

  start: async () => { ... calls /api/voice/start, starts timer ... },
  stop: async () => { ... calls /api/voice/stop, routes to compose ... },
  reset: () => set({ state: 'idle', transcript: '', intent: null }),
}

// src/stores/compose.store.js
{
  type: 'reply' | 'note' | 'event' | 'free' | null,
  context: object | null,
  draft: string,
  to: string,
  subject: string,
  isDrafting: bool,
  isSending: bool,

  generateDraft: async (type, context) => { ... calls /api/compose/draft ... },
  send: async () => { ... calls appropriate /api/actions/* endpoint ... },
  updateDraft: (text) => set({ draft: text }),
}
```

### Polling Strategy

```javascript
// src/hooks/usePolling.js — reusable polling hook

// Nudges: poll every 30s when panel is expanded, 90s when collapsed
// Context: poll every 60s always (used by mascot state)
// Calendar: poll every 5 minutes
// Health: poll every 30s

// All polling uses React's useEffect + setInterval
// Cleanup on unmount or when app goes to background
```

---

## 15. Security

### Required — ship none of these incomplete

**1. API secret (30 minutes to implement)**
```python
# First run: secrets.token_hex(32) stored in SQLite settings
# FastAPI middleware verifies X-ARIA-Token on all non-/health routes
# Electron preload injects token via ipcMain.handle('api:*')
```

**2. Encrypt OAuth tokens**
```python
# pip install keyring cryptography
# Encryption key stored in OS keychain via keyring.set_password("aria","enc_key",key)
# All tokens in SQLite are Fernet-encrypted
# Decrypt only when making API calls, re-encrypt immediately after
```

**3. Bind to 127.0.0.1 only**
```python
uvicorn.run(app, host="127.0.0.1", port=8742, log_level="warning")
```

**4. Ollama first (no PII to internet)**
```python
# Enforce via LLM_PRIORITY order in suggestion_gen.py
# Sanitize before any OpenRouter call
# Log which provider was used per-call to SQLite llm_usage table
```

**5. No nodeIntegration**
```javascript
// All Electron windows: nodeIntegration: false, contextIsolation: true
// All inter-process communication via preload.js contextBridge only
```

---

## 16. Performance Targets

```
Panel expand animation:         perceived instant (<16ms for resize, animation is CSS)
Tab/section switch:             <50ms
Nudge fetch + render:           <200ms (cached data displayed immediately, refresh in background)
Voice: start recording:         <100ms from button click to audio capture
Voice: transcription (tiny):    <1.5s for 10s of speech on average hardware
Ollama draft generation:        <4s on GPU, <12s on CPU-only (acceptable)

Memory:
  Electron (main + 2 renderers): <200MB total RSS
  Python daemon idle:             <180MB RSS
  Total ARIA footprint:           <400MB

CPU idle (panel collapsed):     <0.3% average
CPU active (panel expanded):    <2% average
CPU during voice transcription: spike <40% for <2s, then returns to idle
```

---

## 17. Build Order

Build exactly in this order. Each phase is independently testable.

---

### PHASE 1 — Fix and Boot (Day 1)

**Deliverable: `npm run dev:electron` opens a desktop window with visible UI**

Tasks:
1. Fix `src/main.jsx` — ensure HeroUIProvider wraps app, Tailwind imported
2. Fix `src/App.jsx` — ensure JSX is returned
3. Fix `electron/main.js` — create proper BrowserWindow (no frame, alwaysOnTop:false for now)
4. Add `electron/preload.js` with full contextBridge from Section 6
5. Add `package.json` scripts: `dev:electron`, install `concurrently`, `wait-on`
6. Placeholder UI: centered ARIA mark + "Starting..." + health check dot

Test: `npm run dev:electron` → desktop window opens → shows ARIA placeholder

---

### PHASE 2 — Permanent Strip (Day 1–2)

**Deliverable: a 48px strip lives on the right edge of the screen at all times**

Tasks:
1. Panel window config: `alwaysOnTop: true`, `frame: false`, `transparent: true`, right-anchored
2. `<CollapsedStrip />` component: mascot mark + badge + status dots
3. Mascot states: idle / has_nudge / urgent (no voice yet)
4. Click strip → expand (IPC + window resize)
5. Expand/collapse animation via framer-motion (panelWindow.setBounds is instant — animate in React)

Test: Strip is visible on right edge · click → expands to 310px · skeleton UI inside

---

### PHASE 3 — Nudge Cards (Day 2–3)

**Deliverable: real nudges from the backend appear and can be acted on**

Tasks:
1. Wire `GET /api/nudges/pending` every 30s → Zustand nudge store
2. `<NudgeCard />` component (full spec from Section 7)
3. Context bar (focus state / in meeting)
4. Accept/Snooze/Dismiss → POST to backend + card exit animation
5. Empty state ("All clear.")
6. Mascot updates based on pending count

Test: Start backend → nudges appear in panel → act on them → cards animate out

---

### PHASE 4 — Toast Card (Day 3)

**Deliverable: nudges appear as floating cards when panel is collapsed**

Tasks:
1. Toast BrowserWindow (separate from panel)
2. `<NudgeToast />` with 12s countdown bar (framer-motion)
3. IPC: backend poll in main process → `toast:show` → toast window
4. Suppression checks (fullscreen, microphone, cooldown)
5. Toast queue (max 1 visible, max 3 queued)

Test: Collapse panel → trigger a test nudge → toast appears bottom-right → countdown works

---

### PHASE 5 — Quick Reply (Day 4–5)

**Deliverable: click "Draft reply" → AI drafts a reply → user sends from panel**

Tasks:
1. `<ComposeView />` component (full spec from Section 9)
2. Backend: `POST /api/compose/draft` → Ollama-first draft generation
3. Backend: `POST /api/actions/send_email`
4. Zustand compose store
5. Panel transition animation (nudge list → compose view)
6. Mascot thinking state during draft generation
7. Success/error states

Test: Nudge with email context → "Draft reply" → draft generates → edit → send → success

---

### PHASE 6 — VoiceFlow (Day 5–6)

**Deliverable: press hotkey → speak → transcript → draft → send**

Tasks:
1. Backend: `engine/voice.py` with faster-whisper (see Section 10)
2. Backend: `POST /api/voice/start`, `POST /api/voice/stop`
3. Global hotkey registration in Electron (Cmd+Shift+Space)
4. Voice Zustand store + recording timer
5. Voice button in Quick Actions bar + visual states (listening → processing → ready)
6. Mascot listening state during recording
7. Auto-route voice result to compose view with pre-fill

Test: Press hotkey → speak → transcript appears in compose → AI-drafted reply pre-filled

---

### PHASE 7 — Onboarding (Day 6–7)

**Deliverable: fresh install walks through setup without touching .env**

Tasks:
1. Onboarding Electron window (380×560, centered, normal window)
2. All 6 steps (Section 11)
3. Backend: OAuth flow endpoints, `GET /api/setup/status`, `POST /api/setup/complete`
4. Check `is_configured` on every app launch
5. VoiceFlow test step (step 5)

Test: Delete .env → launch app → onboarding appears → complete all steps → panel works

---

### PHASE 8 — Settings + Connector Health (Day 7–8)

**Deliverable: user can manage all settings from the panel, no .env editing ever**

Tasks:
1. Settings section in panel (collapsed by default)
2. All settings fields wired to `PATCH /api/settings`
3. Connector health display (dots next to each source)
4. Accounts management (add/remove Google)
5. Backend: connector health monitoring + retry logic (Section 2 bug fix)
6. Whisper model selector

Test: Change focus hours in settings → backend respects new hours on next nudge

---

### PHASE 9 — Backend Quality (Day 8–9)

**Deliverable: no silent failures, feedback loop works, memory is split**

Tasks:
1. Nudge TTL (4-hour expiry) → `engine/urgency_engine.py`
2. Feedback loop read-back → `engine/feedback_weights.py` (Section 2 bug fix)
3. Memory split into episodic/semantic/procedural → `storage/memory.py`
4. Ollama as default LLM (already enforced by Rule 1, verify in code)
5. API secret + token encryption (Section 15)
6. Bind to 127.0.0.1

---

### PHASE 10 — Polish (Day 9–10)

**Deliverable: app feels complete, stable, usable by non-technical users**

Tasks:
1. Coming Up section (calendar timeline in panel)
2. Patterns section (collapsed, rhythm bars)
3. First-week experience (Day N of 7 indicator)
4. All error states (backend down, connector error, voice fail)
5. All empty states
6. Auto-start on login (npm `auto-launch` package)
7. Right-click mascot context menu
8. Proper app icon (`.ico` / `.icns`)
9. electron-builder config for Windows `.exe` installer

---

*End of ARIA Desktop PRD v2*
*Estimated build time from current state: 10 focused days*
*Core stack additions needed: faster-whisper, sounddevice, numpy, cryptography, keyring, auto-launch, wait-on, concurrently*