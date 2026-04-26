# Execution Checklist

## Core Setup

- Confirm `aria-desktop/.env` has the Firebase keys and `VITE_ARIA_API_URL`.
- Confirm `aria-backend/.env` has `ARIA_OLLAMA_URL`, `ARIA_OLLAMA_MODEL`, and `ARIA_WHISPER_MODEL`.
- Put the Google OAuth client JSON in `aria-backend/google_credentials.json` or set `GOOGLE_CREDENTIALS_FILE`.
- Make sure the Google redirect URI is `http://localhost:5173/auth/google/callback`.

## Local AI

- Start Ollama locally.
- Pull the configured model once:
  `ollama pull llama3.2`
- Verify the backend can reach Ollama before demoing voice or drafting.

## VoiceFlow

- Ensure the Python environment includes `faster-whisper`.
- Allow microphone access for the Electron app or browser window.
- Test one reply prompt, one note prompt, and one event prompt before the presentation.

## Presentation Mode

- Seed the isolated demo database:
  `py -3 aria-backend\scripts\load_presentation_demo.py --db presentation-demo\aria-presentation.db`
- Launch demo mode from `aria-backend` with `ARIA_DB_PATH=..\presentation-demo\aria-presentation.db`.
- In onboarding, choose `presentation-demo\notes` or click `Use presentation notes`.

## Final Smoke Test

- Login succeeds and opens onboarding first.
- Google connect opens the browser without a backend 500.
- Setup completes and unlocks the panel.
- Voice test produces a transcript and routes to compose.
- The panel shows upcoming context, demo notes, and at least one seeded nudge.
