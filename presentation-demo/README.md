# Presentation Demo Pack

This folder keeps demo-safe notes and seed data separate from real ARIA usage.

What is here:
- `notes/`: local markdown notes you can point onboarding at.
- `seed/presentation_seed.json`: fake events, tasks, and nudges for a believable demo day.
- `voice-prompts.md`: sample phrases for the VoiceFlow demo.

How to use it:
1. Seed a separate demo database:
   `py -3 aria-backend\scripts\load_presentation_demo.py --db presentation-demo\aria-presentation.db`
2. Launch the backend from `aria-backend` with `ARIA_DB_PATH=..\presentation-demo\aria-presentation.db` if you want a fully isolated presentation run.
3. In onboarding, use `presentation-demo\notes` as the notes folder.

Nothing in this folder is tied to a real account or person.
