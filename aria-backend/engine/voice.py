from __future__ import annotations

import base64
import importlib
import logging
import os
import re
import tempfile
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from engine.llm import call_ollama_json


logger = logging.getLogger(__name__)

DEFAULT_WHISPER_MODEL = "tiny"
DEFAULT_WHISPER_DEVICE = "cpu"
DEFAULT_WHISPER_COMPUTE_TYPE = "int8"


def _default_context() -> dict[str, Any]:
    return {
        "target_person": None,
        "content": "",
        "event_date": None,
        "event_time": None,
        "duration_minutes": None,
        "attendees": [],
        "title": None,
        "to": "",
        "original_subject": "",
    }


def empty_voice_response(message: str) -> dict[str, Any]:
    return {
        "transcript": "",
        "intent": "free",
        "context": _default_context(),
        "message": message,
        "engine": {"transcription": "whisper", "intent": "none"},
    }


def _mime_suffix(mime_type: str | None) -> str:
    mapping = {
        "audio/mp4": ".mp4",
        "audio/mpeg": ".mp3",
        "audio/ogg": ".ogg",
        "audio/wav": ".wav",
        "audio/webm": ".webm",
        "audio/webm;codecs=opus": ".webm",
    }
    return mapping.get((mime_type or "").lower(), ".webm")


def _clean_text(value: str | None) -> str:
    return " ".join((value or "").split())


def _coerce_intent(value: Any) -> str:
    intent = str(value or "free").strip().lower()
    return intent if intent in {"reply", "note", "event", "free"} else "free"


def _fallback_voice_intent(text: str) -> tuple[dict[str, Any], str]:
    lowered = text.lower()
    result: dict[str, Any] = {
        "intent": "free",
        "target_person": None,
        "content": text,
        "title": None,
        "event_date": None,
        "event_time": None,
        "duration_minutes": None,
        "attendees": [],
        "to": "",
        "original_subject": "",
    }

    reply_match = re.search(r"(?:reply to|email)\s+([^:,.]+)", lowered, re.IGNORECASE)
    note_match = lowered.startswith("note") or lowered.startswith("remember")
    event_match = any(token in lowered for token in ("schedule", "meeting", "calendar", "call with"))

    if reply_match:
        result["intent"] = "reply"
        result["target_person"] = reply_match.group(1).strip().title()
        result["content"] = re.sub(r"^(reply to|email)\s+[^:,.]+\s*:?\s*", "", text, flags=re.IGNORECASE).strip() or text
    elif note_match:
        result["intent"] = "note"
        result["content"] = re.sub(r"^(note|remember)\s*:?\s*", "", text, flags=re.IGNORECASE).strip() or text
        result["title"] = "Voice note"
    elif event_match:
        result["intent"] = "event"
        result["title"] = text[:72]

    return result, "fallback"


def parse_voice_intent(text: str) -> tuple[dict[str, Any], str]:
    cleaned = _clean_text(text)
    if not cleaned:
        return {"intent": "free", "content": ""}, "none"

    now = datetime.now()
    prompt = f"""
You classify a local desktop assistant voice command and extract structured fields.
Current local date: {now.date().isoformat()}
Current local time: {now.strftime("%H:%M")}

Return JSON only with this exact schema:
{{
  "intent": "reply" | "note" | "event" | "free",
  "target_person": null | string,
  "content": string,
  "title": null | string,
  "event_date": null | "YYYY-MM-DD",
  "event_time": null | "HH:MM",
  "duration_minutes": null | integer,
  "attendees": array of strings,
  "to": null | string,
  "original_subject": null | string
}}

Voice input:
{cleaned}
""".strip()

    try:
        parsed = call_ollama_json(prompt, timeout=25.0)
        return parsed if isinstance(parsed, dict) else {}, "ollama"
    except Exception as exc:
        logger.warning("Voice intent fell back to local rules: %s", exc)
        return _fallback_voice_intent(cleaned)


def _normalize_voice_result(parsed: dict[str, Any], transcript: str) -> dict[str, Any]:
    now = datetime.now()
    intent = _coerce_intent(parsed.get("intent"))
    context = _default_context()

    context["target_person"] = _clean_text(parsed.get("target_person")) or None
    context["content"] = _clean_text(parsed.get("content")) or transcript
    context["title"] = _clean_text(parsed.get("title")) or None
    context["event_date"] = _clean_text(parsed.get("event_date")) or None
    context["event_time"] = _clean_text(parsed.get("event_time")) or None
    context["original_subject"] = _clean_text(parsed.get("original_subject")) or ""
    context["to"] = _clean_text(parsed.get("to")) or ""

    attendees = parsed.get("attendees")
    if isinstance(attendees, list):
        context["attendees"] = [_clean_text(item) for item in attendees if _clean_text(str(item))]

    duration = parsed.get("duration_minutes")
    if isinstance(duration, int) and duration > 0:
        context["duration_minutes"] = duration
    elif isinstance(duration, str) and duration.isdigit():
        context["duration_minutes"] = int(duration)

    if intent == "reply" and not context["original_subject"]:
        person = context["target_person"] or "Follow-up"
        context["original_subject"] = f"Re: {person}"

    if intent == "note" and not context["title"]:
        context["title"] = "Voice note"

    if intent == "event":
        if not context["title"]:
            context["title"] = transcript[:72] or "Voice event"
        if not context["event_date"]:
            context["event_date"] = now.date().isoformat()
        if not context["event_time"]:
            context["event_time"] = (now + timedelta(minutes=30)).strftime("%H:%M")
        if not context["duration_minutes"]:
            context["duration_minutes"] = 30

    return {"intent": intent, "context": context}


class VoiceEngine:
    def __init__(self) -> None:
        self._model = None
        self._whisper_cls = None
        self._load_error: str | None = None

    def _load_whisper_class(self):
        if self._whisper_cls is None:
            self._whisper_cls = importlib.import_module("faster_whisper").WhisperModel
        return self._whisper_cls

    def whisper_model_name(self) -> str:
        return os.getenv("ARIA_WHISPER_MODEL", DEFAULT_WHISPER_MODEL).strip() or DEFAULT_WHISPER_MODEL

    def _ensure_model(self):
        if self._model is not None:
            return self._model

        try:
            whisper_cls = self._load_whisper_class()
            self._model = whisper_cls(
                self.whisper_model_name(),
                device=os.getenv("ARIA_WHISPER_DEVICE", DEFAULT_WHISPER_DEVICE),
                compute_type=os.getenv("ARIA_WHISPER_COMPUTE_TYPE", DEFAULT_WHISPER_COMPUTE_TYPE),
            )
            self._load_error = None
            return self._model
        except Exception as exc:
            self._load_error = str(exc)
            raise RuntimeError(
                "Voice transcription is unavailable. Install faster-whisper and its local runtime dependencies."
            ) from exc

    def dependencies_available(self) -> bool:
        try:
            self._load_whisper_class()
            self._load_error = None
            return True
        except Exception as exc:
            self._load_error = str(exc)
            return False

    def status(self) -> dict[str, Any]:
        return {
            "available": self.dependencies_available(),
            "loaded": self._model is not None,
            "model": self.whisper_model_name(),
            "error": self._load_error,
        }

    def transcribe_base64_audio(self, audio_base64: str, mime_type: str | None = None) -> str:
        if not audio_base64:
            return ""

        try:
            audio_bytes = base64.b64decode(audio_base64)
        except Exception as exc:
            raise RuntimeError("Could not decode the recorded audio payload.") from exc

        if not audio_bytes:
            return ""

        model = self._ensure_model()
        temp_path: Path | None = None

        try:
            with tempfile.NamedTemporaryFile(delete=False, suffix=_mime_suffix(mime_type)) as handle:
                handle.write(audio_bytes)
                temp_path = Path(handle.name)

            segments, _ = model.transcribe(
                str(temp_path),
                language=os.getenv("ARIA_WHISPER_LANGUAGE", "en"),
                vad_filter=True,
            )
            transcript = " ".join(_clean_text(getattr(segment, "text", "")) for segment in segments).strip()
            return transcript
        except RuntimeError:
            raise
        except Exception as exc:
            raise RuntimeError("Local transcription failed. Check microphone access and the Whisper runtime.") from exc
        finally:
            if temp_path is not None:
                temp_path.unlink(missing_ok=True)


def build_voice_response(transcript: str) -> dict[str, Any]:
    cleaned = _clean_text(transcript)
    if not cleaned:
        return empty_voice_response("No speech was detected. Try again closer to the microphone.")

    parsed, engine = parse_voice_intent(cleaned)
    normalized = _normalize_voice_result(parsed if isinstance(parsed, dict) else {}, cleaned)
    return {
        "transcript": cleaned,
        "intent": normalized["intent"],
        "context": normalized["context"],
        "message": None,
        "engine": {"transcription": "whisper", "intent": engine},
    }


voice_engine = VoiceEngine()
