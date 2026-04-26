from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
BACKEND_ROOT = ROOT / "aria-backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from storage.db import DB
from storage.models import NormalizedEvent


DEFAULT_SEED_PATH = ROOT / "presentation-demo" / "seed" / "presentation_seed.json"
DEFAULT_DB_PATH = ROOT / "presentation-demo" / "aria-presentation.db"
DEFAULT_NOTES_PATH = ROOT / "presentation-demo" / "notes"


def purge_previous_demo_data(db: DB) -> None:
    with db.connect() as conn:
        conn.execute("DELETE FROM events WHERE external_id LIKE 'presentation-demo-%'")
        conn.execute("DELETE FROM nudge_log WHERE surface = 'presentation-demo'")
        conn.execute("DELETE FROM tasks WHERE title LIKE '[Demo] %'")
        conn.commit()


def load_seed(seed_path: Path, db_path: Path, notes_path: Path) -> None:
    data = json.loads(seed_path.read_text(encoding="utf-8"))
    db = DB(db_path=db_path)
    db.initialize()
    purge_previous_demo_data(db)

    now = int(time.time())
    events: list[NormalizedEvent] = []
    for item in data.get("events", []):
        start_ts = now + int(item.get("start_offset_minutes", 0)) * 60
        duration_minutes = int(item.get("duration_minutes", 0) or 0)
        end_ts = start_ts + duration_minutes * 60 if duration_minutes > 0 else None
        metadata = dict(item.get("metadata", {}))
        metadata["demo_seed"] = True
        events.append(
            NormalizedEvent(
                external_id=str(item["external_id"]),
                source=str(item["source"]),
                type=str(item["type"]),
                title=item.get("title"),
                start_ts=start_ts,
                end_ts=end_ts,
                metadata_json=metadata,
            )
        )

    db.insert_events(events)

    for task_title in data.get("tasks", []):
        db.add_task(f"[Demo] {task_title}")

    with db.connect() as conn:
        for item in data.get("nudges", []):
            generated_at = now - int(item.get("generated_minutes_ago", 0)) * 60
            conn.execute(
                """
                INSERT INTO nudge_log
                (generated_at, delivered_at, urgency_score, context_json, suggestion_text, reason, surface, outcome)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    generated_at,
                    generated_at,
                    float(item.get("urgency_score", 0.5)),
                    json.dumps(item.get("context", {})),
                    str(item.get("suggestion_text", "")),
                    item.get("reason"),
                    "presentation-demo",
                    item.get("outcome"),
                ),
            )
        conn.commit()

    settings = dict(data.get("settings", {}))
    settings["notes_folder_path"] = str(notes_path)
    settings["is_configured"] = True
    db.update_settings(settings)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Seed a presentation-safe ARIA database.")
    parser.add_argument("--seed", type=Path, default=DEFAULT_SEED_PATH, help="Path to the presentation seed JSON.")
    parser.add_argument("--db", type=Path, default=DEFAULT_DB_PATH, help="Output SQLite database path.")
    parser.add_argument("--notes", type=Path, default=DEFAULT_NOTES_PATH, help="Notes folder to wire into settings.")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    args.db.parent.mkdir(parents=True, exist_ok=True)
    args.notes.mkdir(parents=True, exist_ok=True)
    load_seed(args.seed, args.db, args.notes)
    print(f"Presentation database ready at: {args.db}")
    print(f"Notes folder configured as: {args.notes}")
    print("Set ARIA_DB_PATH to this database if you want to launch ARIA in demo mode.")


if __name__ == "__main__":
    main()
