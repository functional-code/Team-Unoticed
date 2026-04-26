from __future__ import annotations

import json
import os

import requests


DEFAULT_OLLAMA_URL = "http://127.0.0.1:11434"
DEFAULT_OLLAMA_MODEL = "llama3.2"
DEFAULT_OPENROUTER_MODEL = "openrouter/auto"


def get_ollama_url() -> str:
    return os.getenv("ARIA_OLLAMA_URL", DEFAULT_OLLAMA_URL).rstrip("/")


def get_ollama_model() -> str:
    return os.getenv("ARIA_OLLAMA_MODEL", DEFAULT_OLLAMA_MODEL).strip() or DEFAULT_OLLAMA_MODEL


def ollama_is_available(timeout: float = 3.0) -> bool:
    try:
        response = requests.get(f"{get_ollama_url()}/api/tags", timeout=timeout)
        return response.ok
    except requests.RequestException:
        return False


def call_ollama_text(prompt: str, timeout: float = 20.0) -> str:
    response = requests.post(
        f"{get_ollama_url()}/api/generate",
        json={"model": get_ollama_model(), "prompt": prompt, "stream": False},
        timeout=timeout,
    )
    response.raise_for_status()
    return response.json().get("response", "").strip()


def call_ollama_json(prompt: str, timeout: float = 20.0) -> dict:
    response = requests.post(
        f"{get_ollama_url()}/api/generate",
        json={
            "model": get_ollama_model(),
            "prompt": prompt,
            "stream": False,
            "format": "json",
        },
        timeout=timeout,
    )
    response.raise_for_status()
    return json.loads(response.json().get("response", "").strip() or "{}")


def _require_openrouter_key() -> str:
    api_key = os.getenv("OPENROUTER_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("OPENROUTER_API_KEY not set")
    return api_key


def call_openrouter_text(prompt: str, timeout: float = 20.0) -> str:
    api_key = _require_openrouter_key()
    response = requests.post(
        "https://openrouter.ai/api/v1/chat/completions",
        headers={"Authorization": f"Bearer {api_key}"},
        json={
            "model": DEFAULT_OPENROUTER_MODEL,
            "messages": [{"role": "user", "content": prompt}],
        },
        timeout=timeout,
    )
    response.raise_for_status()
    return response.json()["choices"][0]["message"]["content"].strip()


def call_openrouter_json(prompt: str, timeout: float = 20.0) -> dict:
    api_key = _require_openrouter_key()
    response = requests.post(
        "https://openrouter.ai/api/v1/chat/completions",
        headers={"Authorization": f"Bearer {api_key}"},
        json={
            "model": DEFAULT_OPENROUTER_MODEL,
            "response_format": {"type": "json_object"},
            "messages": [{"role": "user", "content": prompt}],
        },
        timeout=timeout,
    )
    response.raise_for_status()
    return json.loads(response.json()["choices"][0]["message"]["content"].strip())


def call_llm_text(prompt: str, timeout: float = 20.0) -> str:
    try:
        return call_ollama_text(prompt, timeout=timeout)
    except Exception:
        return call_openrouter_text(prompt, timeout=timeout)


def call_llm_json(prompt: str, timeout: float = 20.0) -> dict:
    try:
        return call_ollama_json(prompt, timeout=timeout)
    except Exception:
        return call_openrouter_json(prompt, timeout=timeout)
