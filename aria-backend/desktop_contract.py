from __future__ import annotations

import json
import time
from datetime import datetime, timedelta
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from connectors.account_manager import AccountManager
from engine.action_engine import ActionEngine
from engine.behavior_model import BehaviorModel
from engine.voice import build_voice_response, empty_voice_response, voice_engine
from storage.db import DB


router = APIRouter()
db = DB()
behavior_model = BehaviorModel()
voice_session: dict[str, Any] = {"recording": False, "started_at": None}


class NudgeSnoozePayload(BaseModel):
    minutes: int = Field(default=30, ge=1, le=1440)


class ComposeDraftPayload(BaseModel):
    type: str = "free"
    context: dict[str, Any] = Field(default_factory=dict)


class VoiceStopPayload(BaseModel):
    audio_base64: str | None = None
    mime_type: str | None = None
    mock_transcript: str | None = None


def _json_load(value: str | None) -> dict[str, Any]:
    if not value:
        return {}
    try:
        data = json.loads(value)
        return data if isinstance(data, dict) else {}
    except json.JSONDecodeError:
        return {}


def _urgency_label(score: float) -> str:
    if score >= 0.8:
        return "urgent"
    if score >= 0.45:
        return "queued"
    return "low"


def _primary_action(reason: str | None) -> tuple[str, str]:
    if reason == "unread_important_emails":
        return ("Draft reply", "draft_reply")
    if reason == "meeting_soon_no_prep":
        return ("Draft prep note", "note")
    if reason == "morning_planning":
        return ("Draft plan", "free")
    if reason == "high_meeting_load":
        return ("Plan next hour", "free")
    return ("Review", "free")


def _nudge_title(text: str) -> str:
    cleaned = " ".join((text or "").split())
    if not cleaned:
        return "ARIA suggestion"
    sentence = cleaned.split(".")[0].strip()
    return sentence[:84] + ("..." if len(sentence) > 84 else "")


def _format_nudge(row: dict[str, Any]) -> dict[str, Any]:
    score = float(row.get("urgency_score") or 0)
    reason = row.get("reason")
    context = _json_load(row.get("context_json"))
    primary_label, primary_type = _primary_action(reason)
    return {
        "id": str(row["id"]),
        "title": _nudge_title(row.get("suggestion_text", "")),
        "reason": row.get("reason") or "ARIA noticed this is worth attention now.",
        "urgency": _urgency_label(score),
        "score": score,
        "nudge_type": reason or "general",
        "primary_action_label": primary_label,
        "primary_action_type": primary_type,
        "entity_name": context.get("sender_name") or context.get("person") or context.get("meeting_title"),
        "context": context,
        "body": row.get("suggestion_text", ""),
        "outcome": row.get("outcome"),
        "generated_at": row.get("generated_at"),
    }


def _fetch_nudge_row(nudge_id: str) -> dict[str, Any]:
    with db.connect() as conn:
        row = conn.execute(
            """
            SELECT id, generated_at, urgency_score, context_json, suggestion_text, reason,
                   surface, outcome, snoozed_until
            FROM nudge_log
            WHERE id = ?
            """,
            (nudge_id,),
        ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="nudge not found")
    return dict(row)


def _primary_account_id() -> str | None:
    manager = AccountManager(db)
    accounts = manager.get_all_accounts()
    if not accounts:
        return None
    google = next((account for account in accounts if account.get("provider") == "google"), None)
    return (google or accounts[0]).get("id")


@router.get("/api/context/current")
def current_context() -> dict[str, Any]:
    now = int(time.time())
    events = [dict(row) for row in db.get_upcoming_events(horizon_seconds=6 * 3600)]
    behavior_model.train(events)

    active_focus = None
    active_meeting = None
    next_meeting = None
    for event in events:
        start_ts = int(event.get("start_ts") or 0)
        end_ts = int(event.get("end_ts") or start_ts)
        event_type = event.get("type")
        if event_type == "meeting" and start_ts >= now and next_meeting is None:
            next_meeting = event
        if start_ts <= now <= end_ts:
            if event_type == "focus" and active_focus is None:
                active_focus = event
            if event_type == "meeting" and active_meeting is None:
                active_meeting = event

    model_state = behavior_model.classify_cognitive_state(events)
    if active_meeting:
        workload_state = "in_meeting"
    elif active_focus or model_state == "deep_focus":
        workload_state = "deep_focus"
    elif model_state == "overloaded":
        workload_state = "overloaded"
    else:
        workload_state = "normal"

    focus_remaining = None
    if active_focus:
        focus_remaining = max(0, int((int(active_focus.get("end_ts") or now) - now) / 60))

    meeting_in_minutes = None
    if next_meeting:
        meeting_in_minutes = max(0, int((int(next_meeting.get("start_ts") or now) - now) / 60))

    with db.connect() as conn:
        task_row = conn.execute("SELECT COUNT(*) AS count FROM tasks WHERE done = 0").fetchone()

    prediction = behavior_model.predict(now + 1800)
    return {
        "workload_state": workload_state,
        "focus_remaining_minutes": focus_remaining,
        "meeting_in_minutes": meeting_in_minutes,
        "open_tasks_count": int(task_row["count"]) if task_row else 0,
        "predicted_next_activity": prediction.get("predicted_next_activity", "focus"),
    }


@router.get("/api/nudges/pending")
def nudges_pending() -> dict[str, list[dict[str, Any]]]:
    now = int(time.time())
    db.expire_queued_nudges(4 * 3600)
    with db.connect() as conn:
        rows = conn.execute(
            """
            SELECT id, generated_at, urgency_score, context_json, suggestion_text, reason,
                   surface, outcome, snoozed_until
            FROM nudge_log
            WHERE generated_at >= ?
              AND (outcome IS NULL OR (outcome = 'snoozed' AND (snoozed_until IS NULL OR snoozed_until <= ?)))
            ORDER BY urgency_score DESC, generated_at DESC
            """,
            (now - 4 * 3600, now),
        ).fetchall()
    return {"nudges": [_format_nudge(dict(row)) for row in rows]}


@router.get("/api/nudges/today")
def nudges_today(status: str | None = Query(default=None)) -> dict[str, list[dict[str, Any]]]:
    since = int(time.time()) - 24 * 3600
    query = """
        SELECT id, generated_at, urgency_score, context_json, suggestion_text, reason,
               surface, outcome, snoozed_until
        FROM nudge_log
        WHERE generated_at >= ?
    """
    params: list[Any] = [since]
    if status == "resolved":
        query += " AND outcome IS NOT NULL"
    query += " ORDER BY generated_at DESC"
    with db.connect() as conn:
        rows = conn.execute(query, params).fetchall()
    return {"nudges": [_format_nudge(dict(row)) for row in rows]}


@router.post("/api/nudges/{nudge_id}/accept")
def nudge_accept(nudge_id: str) -> dict[str, bool]:
    if not db.update_nudge_feedback(int(nudge_id), "accepted"):
        raise HTTPException(status_code=404, detail="nudge not found")
    return {"success": True}


@router.post("/api/nudges/{nudge_id}/dismiss")
def nudge_dismiss(nudge_id: str) -> dict[str, bool]:
    if not db.update_nudge_feedback(int(nudge_id), "dismissed"):
        raise HTTPException(status_code=404, detail="nudge not found")
    return {"success": True}


@router.post("/api/nudges/{nudge_id}/ignore")
def nudge_ignore(nudge_id: str) -> dict[str, bool]:
    if not db.update_nudge_feedback(int(nudge_id), "ignored"):
        raise HTTPException(status_code=404, detail="nudge not found")
    return {"success": True}


@router.post("/api/nudges/{nudge_id}/snooze")
def nudge_snooze(nudge_id: str, payload: NudgeSnoozePayload) -> dict[str, bool]:
    snoozed_until = int(time.time()) + payload.minutes * 60
    with db.connect() as conn:
        cur = conn.execute(
            "UPDATE nudge_log SET outcome = 'snoozed', snoozed_until = ? WHERE id = ?",
            (snoozed_until, nudge_id),
        )
        conn.commit()
    if cur.rowcount <= 0:
        raise HTTPException(status_code=404, detail="nudge not found")
    return {"success": True}


@router.get("/api/accounts/google/status")
def google_status() -> dict[str, Any]:
    manager = AccountManager(db)
    return manager.get_google_status()


@router.post("/api/compose/draft")
def compose_draft(payload: ComposeDraftPayload) -> dict[str, Any]:
    context = payload.context or {}
    draft_type = payload.type or "free"
    engine = ActionEngine(db)

    if draft_type == "reply":
        context_lines = [
            f"Sender: {context.get('sender_name') or 'Unknown'}",
            f"Subject: {context.get('original_subject') or 'No subject'}",
            f"Summary: {context.get('original_body_summary') or context.get('nudge_reason') or ''}",
            f"Voice transcript: {context.get('voice_transcript') or ''}",
        ]
        draft = engine.draft_email_reply("\n".join(line for line in context_lines if line.strip()))
        return {
            "draft": draft,
            "to": context.get("to") or "",
            "subject": context.get("original_subject") or "",
        }

    if draft_type == "note":
        base = context.get("voice_transcript") or context.get("content") or context.get("nudge_reason") or ""
        draft = base.strip() or "Capture the key follow-up from this moment."
        return {"draft": draft}

    if draft_type == "event":
        title = context.get("title") or "New event"
        date_value = context.get("event_date") or datetime.now().date().isoformat()
        time_value = context.get("event_time") or "09:00"
        draft = f"{title}\nDate: {date_value}\nTime: {time_value}\nDuration: 30 minutes"
        return {"draft": draft}

    summary = context.get("voice_transcript") or context.get("nudge_reason") or "Plan the next step clearly and briefly."
    return {"draft": summary.strip()}


@router.post("/api/voice/start")
def voice_start() -> dict[str, Any]:
    voice_session["recording"] = True
    voice_session["started_at"] = time.time()
    return {
        "status": "recording",
        "voice_ready": voice_engine.status()["available"],
    }


@router.post("/api/voice/stop")
def voice_stop(payload: VoiceStopPayload | None = None) -> dict[str, Any]:
    payload = payload or VoiceStopPayload()

    if not voice_session["recording"] and not payload.audio_base64 and not payload.mock_transcript:
        return empty_voice_response("Voice recording is not active.")

    started_at = voice_session.get("started_at") or time.time()
    elapsed = max(1, int(time.time() - started_at))

    try:
        transcript = (payload.mock_transcript or "").strip()
        if not transcript and payload.audio_base64:
            transcript = voice_engine.transcribe_base64_audio(payload.audio_base64, payload.mime_type)

        if not transcript:
            return empty_voice_response("No audio was captured. Allow microphone access and try again.")

        result = build_voice_response(transcript)
        result["captured_seconds"] = elapsed
        return result
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        voice_session["recording"] = False
        voice_session["started_at"] = None


@router.get("/api/desktop/nudges/{nudge_id}")
def get_desktop_nudge(nudge_id: str) -> dict[str, Any]:
    return _format_nudge(_fetch_nudge_row(nudge_id))
