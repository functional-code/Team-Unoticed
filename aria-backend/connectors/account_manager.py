import json
import logging
import os
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List

import requests
from google_auth_oauthlib.flow import Flow

from storage.db import DB

logger = logging.getLogger(__name__)

GOOGLE_SCOPES = [
    "openid",
    "https://www.googleapis.com/auth/userinfo.email",
    "https://www.googleapis.com/auth/calendar.readonly",
    "https://www.googleapis.com/auth/gmail.readonly",
]

OUTLOOK_SCOPES = ["Calendars.Read", "Mail.Read", "offline_access", "User.Read"]

DEFAULT_GOOGLE_REDIRECT_URI = "http://localhost:5173/auth/google/callback"
DEFAULT_OUTLOOK_REDIRECT_URI = "http://localhost:5173/auth/outlook/callback"
BACKEND_ROOT = Path(__file__).resolve().parents[1]


class AccountManager:
    def __init__(self, db: DB):
        self.db = db

    def _google_redirect_uri(self) -> str:
        return os.getenv("GOOGLE_REDIRECT_URI", DEFAULT_GOOGLE_REDIRECT_URI).strip() or DEFAULT_GOOGLE_REDIRECT_URI

    def _outlook_redirect_uri(self) -> str:
        return os.getenv("OUTLOOK_REDIRECT_URI", DEFAULT_OUTLOOK_REDIRECT_URI).strip() or DEFAULT_OUTLOOK_REDIRECT_URI

    def _google_credentials_candidates(self) -> list[Path]:
        candidates: list[Path] = []
        env_value = os.getenv("GOOGLE_CREDENTIALS_FILE", "").strip()
        if env_value:
            env_path = Path(env_value).expanduser()
            if not env_path.is_absolute():
                env_path = BACKEND_ROOT / env_path
            candidates.append(env_path)

        candidates.extend(
            [
                BACKEND_ROOT / "google_credentials.json",
                BACKEND_ROOT / "google-credentials.json",
                BACKEND_ROOT / "credentials.json",
            ]
        )
        candidates.extend(sorted(BACKEND_ROOT.glob("client_secret*.json")))

        deduped: list[Path] = []
        seen: set[str] = set()
        for candidate in candidates:
            key = str(candidate)
            if key in seen:
                continue
            seen.add(key)
            deduped.append(candidate)
        return deduped

    def _resolve_google_credentials_file(self) -> Path | None:
        for candidate in self._google_credentials_candidates():
            if candidate.exists() and candidate.is_file():
                return candidate
        return None

    def _google_config_error_message(self) -> str:
        configured_path = os.getenv("GOOGLE_CREDENTIALS_FILE", "").strip()
        if configured_path:
            expected = Path(configured_path).expanduser()
            if not expected.is_absolute():
                expected = BACKEND_ROOT / expected
            return (
                f"Google Calendar setup could not find the credentials file at "
                f"'{expected}'. Update GOOGLE_CREDENTIALS_FILE in aria-backend/.env "
                f"or place google_credentials.json in aria-backend/."
            )
        return (
            "Google Calendar setup needs a Google OAuth client JSON file. "
            "Set GOOGLE_CREDENTIALS_FILE in aria-backend/.env or place "
            "google_credentials.json in aria-backend/."
        )

    def _require_google_credentials_file(self) -> Path:
        credentials_file = self._resolve_google_credentials_file()
        if credentials_file is None:
            raise ValueError(self._google_config_error_message())
        return credentials_file

    def _read_google_client_config(self, credentials_file: Path) -> dict[str, Any]:
        with credentials_file.open("r", encoding="utf-8") as handle:
            data = json.load(handle)
        config = data.get("installed") or data.get("web") or {}
        if not config:
            raise ValueError(
                "Google credentials JSON is invalid. Expected an 'installed' or 'web' client configuration."
            )
        return config

    def get_google_status(self) -> dict[str, Any]:
        account = next(
            (item for item in self.get_all_accounts() if item.get("provider") == "google"),
            None,
        )
        credentials_file = self._resolve_google_credentials_file()
        available = credentials_file is not None

        if account:
            status = "connected"
            message = None
        elif available:
            status = "pending"
            message = None
        else:
            status = "unavailable"
            message = self._google_config_error_message()

        return {
            "status": status,
            "email": account.get("email") if account else None,
            "available": available,
            "credentials_path": str(credentials_file) if credentials_file else None,
            "message": message,
        }

    def get_google_auth_url(self) -> str:
        credentials_file = self._require_google_credentials_file()
        flow = Flow.from_client_secrets_file(
            str(credentials_file),
            scopes=GOOGLE_SCOPES,
            redirect_uri=self._google_redirect_uri(),
        )
        auth_url, _ = flow.authorization_url(prompt="consent")
        return auth_url

    def add_google_account(self, auth_code: str) -> str:
        credentials_file = self._require_google_credentials_file()
        flow = Flow.from_client_secrets_file(
            str(credentials_file),
            scopes=GOOGLE_SCOPES,
            redirect_uri=self._google_redirect_uri(),
        )
        flow.fetch_token(code=auth_code)
        creds = flow.credentials

        userinfo_resp = requests.get(
            "https://www.googleapis.com/oauth2/v2/userinfo",
            headers={"Authorization": f"Bearer {creds.token}"},
            timeout=15,
        )
        userinfo_resp.raise_for_status()
        email = userinfo_resp.json().get("email", "unknown_google_user")

        account_id = str(uuid.uuid4())
        self._store_account(
            account_id=account_id,
            provider="google",
            email=email,
            access_token=creds.token,
            refresh_token=creds.refresh_token,
            expires_in=creds.expiry.timestamp() - time.time() if creds.expiry else 3600,
        )
        return account_id

    def get_outlook_auth_url(self) -> str:
        client_id = os.getenv("OUTLOOK_CLIENT_ID")
        tenant = os.getenv("OUTLOOK_TENANT_ID", "common")
        if not client_id:
            raise ValueError("OUTLOOK_CLIENT_ID missing from environment")

        auth_url = (
            f"https://login.microsoftonline.com/{tenant}/oauth2/v2.0/authorize?"
            f"client_id={client_id}&response_type=code&redirect_uri={self._outlook_redirect_uri()}"
            f"&response_mode=query&scope={' '.join(OUTLOOK_SCOPES)}"
        )
        return auth_url

    def add_outlook_account(self, auth_code: str) -> str:
        client_id = os.getenv("OUTLOOK_CLIENT_ID")
        client_secret = os.getenv("OUTLOOK_CLIENT_SECRET")
        tenant = os.getenv("OUTLOOK_TENANT_ID", "common")

        if not client_id or not client_secret:
            raise ValueError("OUTLOOK_CLIENT_ID or OUTLOOK_CLIENT_SECRET missing")

        token_url = f"https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token"
        data = {
            "client_id": client_id,
            "scope": " ".join(OUTLOOK_SCOPES),
            "code": auth_code,
            "redirect_uri": self._outlook_redirect_uri(),
            "grant_type": "authorization_code",
            "client_secret": client_secret,
        }

        resp = requests.post(token_url, data=data, timeout=15)
        resp.raise_for_status()
        tokens = resp.json()

        me_resp = requests.get(
            "https://graph.microsoft.com/v1.0/me",
            headers={"Authorization": f"Bearer {tokens['access_token']}"},
            timeout=15,
        )
        me_resp.raise_for_status()
        me_data = me_resp.json()
        email = me_data.get("mail") or me_data.get("userPrincipalName") or "unknown_outlook_user"

        account_id = str(uuid.uuid4())
        self._store_account(
            account_id=account_id,
            provider="outlook",
            email=email,
            access_token=tokens["access_token"],
            refresh_token=tokens.get("refresh_token"),
            expires_in=tokens.get("expires_in", 3600),
        )
        return account_id

    def _store_account(
        self,
        account_id: str,
        provider: str,
        email: str,
        access_token: str,
        refresh_token: str | None,
        expires_in: float,
    ):
        expires_at = int(time.time() + expires_in)
        added_at = int(time.time())
        with self.db.connect() as conn:
            conn.execute(
                """
                INSERT INTO accounts (id, provider, email, access_token, refresh_token, expires_at, added_at, is_active)
                VALUES (?, ?, ?, ?, ?, ?, ?, 1)
                """,
                (account_id, provider, email, access_token, refresh_token, expires_at, added_at),
            )
            conn.commit()

    def get_all_accounts(self) -> List[Dict[str, Any]]:
        with self.db.connect() as conn:
            rows = conn.execute("SELECT * FROM accounts WHERE is_active = 1").fetchall()
            return [dict(row) for row in rows]

    def remove_account(self, account_id: str):
        with self.db.connect() as conn:
            conn.execute("UPDATE accounts SET is_active = 0 WHERE id = ?", (account_id,))
            conn.commit()

    def refresh_token_if_needed(self, account_id: str) -> str:
        with self.db.connect() as conn:
            row = conn.execute(
                "SELECT * FROM accounts WHERE id = ? AND is_active = 1",
                (account_id,),
            ).fetchone()
            if not row:
                raise ValueError(f"Account {account_id} not found or inactive")

            account = dict(row)
            now = int(time.time())
            if account["expires_at"] > now + 300:
                return account["access_token"]

            if account["provider"] == "google":
                return self._refresh_google(account)
            if account["provider"] == "outlook":
                return self._refresh_outlook(account)
            raise ValueError(f"Unknown provider: {account['provider']}")

    def _refresh_google(self, account: dict) -> str:
        if not account.get("refresh_token"):
            raise ValueError("No refresh token available for Google account")

        credentials_file = self._require_google_credentials_file()
        creds_data = self._read_google_client_config(credentials_file)
        client_id = creds_data.get("client_id")
        client_secret = creds_data.get("client_secret")

        resp = requests.post(
            "https://oauth2.googleapis.com/token",
            data={
                "client_id": client_id,
                "client_secret": client_secret,
                "refresh_token": account["refresh_token"],
                "grant_type": "refresh_token",
            },
            timeout=15,
        )
        resp.raise_for_status()
        data = resp.json()

        new_access_token = data["access_token"]
        expires_in = data.get("expires_in", 3600)
        expires_at = int(time.time()) + expires_in

        with self.db.connect() as conn:
            conn.execute(
                "UPDATE accounts SET access_token = ?, expires_at = ? WHERE id = ?",
                (new_access_token, expires_at, account["id"]),
            )
            conn.commit()

        return new_access_token

    def _refresh_outlook(self, account: dict) -> str:
        if not account.get("refresh_token"):
            raise ValueError("No refresh token available for Outlook account")

        client_id = os.getenv("OUTLOOK_CLIENT_ID")
        client_secret = os.getenv("OUTLOOK_CLIENT_SECRET")
        tenant = os.getenv("OUTLOOK_TENANT_ID", "common")

        resp = requests.post(
            f"https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token",
            data={
                "client_id": client_id,
                "client_secret": client_secret,
                "refresh_token": account["refresh_token"],
                "grant_type": "refresh_token",
            },
            timeout=15,
        )
        resp.raise_for_status()
        data = resp.json()

        new_access_token = data["access_token"]
        new_refresh_token = data.get("refresh_token", account["refresh_token"])
        expires_in = data.get("expires_in", 3600)
        expires_at = int(time.time()) + expires_in

        with self.db.connect() as conn:
            conn.execute(
                "UPDATE accounts SET access_token = ?, refresh_token = ?, expires_at = ? WHERE id = ?",
                (new_access_token, new_refresh_token, expires_at, account["id"]),
            )
            conn.commit()

        return new_access_token
