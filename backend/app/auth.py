"""Authentication, user profile management, and saved chat history (SQLite + stdlib crypto)."""

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
from pathlib import Path
from typing import Any, Optional

from pydantic import BaseModel, Field, field_validator

_DEFAULT_DB_PATH = Path(__file__).resolve().parents[1] / "data" / "briefready_auth.db"
_REVOKED_TOKENS: set[str] = set()


def _get_db_path() -> Path:
    custom = os.getenv("AUTH_DB_PATH", "").strip()
    return Path(custom) if custom else _DEFAULT_DB_PATH


def _get_secret_key() -> bytes:
    raw = os.getenv("AUTH_SECRET_KEY", "").strip()
    if raw:
        return raw.encode("utf-8")
    # Ephemeral process-local secret fallback for local dev without .env key
    if not hasattr(_get_secret_key, "_fallback"):
        _get_secret_key._fallback = secrets.token_bytes(32)  # type: ignore[attr-defined]
    return _get_secret_key._fallback  # type: ignore[attr-defined]


def validate_password_strength(password: str) -> str:
    """Enforce >=6 chars with uppercase, lowercase, digit, and special character."""
    if len(password) < 6:
        raise ValueError("Password must be at least 6 characters long.")
    if len(password) > 128:
        raise ValueError("Password must be at most 128 characters.")
    if not re.search(r"[A-Z]", password):
        raise ValueError("Password must include at least one uppercase letter.")
    if not re.search(r"[a-z]", password):
        raise ValueError("Password must include at least one lowercase letter.")
    if not re.search(r"\d", password):
        raise ValueError("Password must include at least one digit.")
    if not re.search(r"[^A-Za-z0-9]", password):
        raise ValueError("Password must include at least one special character.")
    return password


class SignupRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    email: str = Field(..., min_length=3, max_length=160)
    password: str = Field(..., min_length=6, max_length=128)
    role_title: str = Field(default="Freelancer", max_length=80)

    @field_validator("name")
    @classmethod
    def check_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Name cannot be empty.")
        return cleaned

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Please enter a valid email address.")
        return cleaned

    @field_validator("password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return validate_password_strength(v)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=160)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return v.strip().lower()


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    role_title: Optional[str] = Field(default=None, min_length=1, max_length=80)
    current_password: Optional[str] = Field(default=None, max_length=128)
    new_password: Optional[str] = Field(default=None, max_length=128)

    @field_validator("new_password")
    @classmethod
    def check_new_password(cls, v: Optional[str]) -> Optional[str]:
        if v is None or v == "":
            return None
        return validate_password_strength(v)


class UserProfile(BaseModel):
    id: int
    name: str
    email: str
    role_title: str
    created_at: int


class AuthResponse(BaseModel):
    token: str
    user: UserProfile


class ChatCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=140)
    request_text: str = Field(..., min_length=1, max_length=5000)
    reply_text: str = Field(default="", max_length=3000)
    analysis: dict[str, Any]
    approved: bool = False


class ChatUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=140)
    reply_text: Optional[str] = Field(default=None, max_length=3000)
    analysis: Optional[dict[str, Any]] = None
    approved: Optional[bool] = None


class ChatRecord(BaseModel):
    id: int
    title: str
    request_text: str
    reply_text: str
    analysis: dict[str, Any]
    approved: bool
    created_at: int
    updated_at: int


def _connect() -> sqlite3.Connection:
    db_path = _get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=10.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    conn.execute("PRAGMA busy_timeout = 5000")
    return conn


def init_auth_db() -> None:
    """Create users and chat_sessions tables if they do not exist."""
    with _connect() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                role_title TEXT NOT NULL DEFAULT 'Freelancer',
                password_hash TEXT NOT NULL,
                created_at INTEGER NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS chat_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                request_text TEXT NOT NULL,
                reply_text TEXT NOT NULL DEFAULT '',
                analysis_json TEXT NOT NULL,
                approved INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
            """
        )
        conn.commit()


def _hash_password(password: str, salt_hex: Optional[str] = None) -> str:
    salt = bytes.fromhex(salt_hex) if salt_hex else secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120_000)
    return f"{salt.hex()}${dk.hex()}"


def _verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt_hex, expected_hex = stored_hash.split("$", 1)
    except ValueError:
        return False
    candidate = _hash_password(password, salt_hex=salt_hex)
    return hmac.compare_digest(candidate, stored_hash)


def _sign_token(user_id: int, ttl_seconds: int = 86400 * 7) -> str:
    payload = {
        "uid": user_id,
        "exp": int(time.time()) + ttl_seconds,
        "jti": secrets.token_hex(8),
    }
    raw = base64.urlsafe_b64encode(json.dumps(payload).encode("utf-8")).decode("ascii")
    sig = hmac.new(_get_secret_key(), raw.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{raw}.{sig}"


def verify_token(token: str) -> Optional[int]:
    if not token or token in _REVOKED_TOKENS:
        return None
    try:
        raw, sig = token.split(".", 1)
        expected_sig = hmac.new(_get_secret_key(), raw.encode("ascii"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected_sig):
            return None
        payload = json.loads(base64.urlsafe_b64decode(raw.encode("ascii")).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return int(payload["uid"])
    except Exception:  # noqa: BLE001
        return None


def revoke_token(token: str) -> None:
    if token:
        _REVOKED_TOKENS.add(token)


def _row_to_user(row: sqlite3.Row) -> UserProfile:
    return UserProfile(
        id=int(row["id"]),
        name=str(row["name"]),
        email=str(row["email"]),
        role_title=str(row["role_title"]),
        created_at=int(row["created_at"]),
    )


def _row_to_chat(row: sqlite3.Row) -> ChatRecord:
    return ChatRecord(
        id=int(row["id"]),
        title=str(row["title"]),
        request_text=str(row["request_text"]),
        reply_text=str(row["reply_text"]),
        analysis=json.loads(str(row["analysis_json"])),
        approved=bool(row["approved"]),
        created_at=int(row["created_at"]),
        updated_at=int(row["updated_at"]),
    )


def create_user(req: SignupRequest) -> AuthResponse:
    init_auth_db()
    now = int(time.time())
    pw_hash = _hash_password(req.password)
    with _connect() as conn:
        existing = conn.execute("SELECT id FROM users WHERE email = ?", (req.email,)).fetchone()
        if existing is not None:
            raise ValueError("An account with this email already exists.")
        cur = conn.execute(
            "INSERT INTO users (name, email, role_title, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
            (req.name, req.email, req.role_title.strip() or "Freelancer", pw_hash, now),
        )
        conn.commit()
        user_id = int(cur.lastrowid)
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    assert row is not None
    return AuthResponse(token=_sign_token(user_id), user=_row_to_user(row))


def authenticate_user(req: LoginRequest) -> Optional[AuthResponse]:
    init_auth_db()
    with _connect() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (req.email,)).fetchone()
    if row is None or not _verify_password(req.password, str(row["password_hash"])):
        return None
    user = _row_to_user(row)
    return AuthResponse(token=_sign_token(user.id), user=user)


def get_user_by_id(user_id: int) -> Optional[UserProfile]:
    init_auth_db()
    with _connect() as conn:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    return _row_to_user(row) if row is not None else None


def update_user_profile(user_id: int, req: ProfileUpdateRequest) -> UserProfile:
    init_auth_db()
    with _connect() as conn:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if row is None:
            raise LookupError("User not found.")

        name = req.name.strip() if req.name is not None else str(row["name"])
        if not name:
            raise ValueError("Name cannot be empty.")
        role_title = (
            req.role_title.strip() if req.role_title is not None else str(row["role_title"])
        ) or "Freelancer"

        pw_hash = str(row["password_hash"])
        if req.new_password is not None:
            if not req.current_password or not _verify_password(req.current_password, pw_hash):
                raise ValueError("Current password is incorrect.")
            pw_hash = _hash_password(req.new_password)

        conn.execute(
            "UPDATE users SET name = ?, role_title = ?, password_hash = ? WHERE id = ?",
            (name, role_title, pw_hash, user_id),
        )
        conn.commit()
        updated = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    assert updated is not None
    return _row_to_user(updated)


def delete_user_account(user_id: int) -> bool:
    init_auth_db()
    with _connect() as conn:
        cur = conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
        conn.commit()
        return cur.rowcount > 0


def list_user_chats(user_id: int) -> list[ChatRecord]:
    init_auth_db()
    with _connect() as conn:
        rows = conn.execute(
            "SELECT * FROM chat_sessions WHERE user_id = ? ORDER BY updated_at DESC, id DESC",
            (user_id,),
        ).fetchall()
    return [_row_to_chat(row) for row in rows]


def create_user_chat(user_id: int, req: ChatCreateRequest) -> ChatRecord:
    init_auth_db()
    now = int(time.time())
    with _connect() as conn:
        cur = conn.execute(
            """
            INSERT INTO chat_sessions (user_id, title, request_text, reply_text, analysis_json, approved, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user_id,
                req.title.strip(),
                req.request_text,
                req.reply_text,
                json.dumps(req.analysis, ensure_ascii=False),
                int(req.approved),
                now,
                now,
            ),
        )
        conn.commit()
        chat_id = int(cur.lastrowid)
        row = conn.execute("SELECT * FROM chat_sessions WHERE id = ?", (chat_id,)).fetchone()
    assert row is not None
    return _row_to_chat(row)


def update_user_chat(user_id: int, chat_id: int, req: ChatUpdateRequest) -> Optional[ChatRecord]:
    init_auth_db()
    with _connect() as conn:
        row = conn.execute(
            "SELECT * FROM chat_sessions WHERE id = ? AND user_id = ?",
            (chat_id, user_id),
        ).fetchone()
        if row is None:
            return None

        title = req.title.strip() if req.title is not None else str(row["title"])
        reply_text = req.reply_text if req.reply_text is not None else str(row["reply_text"])
        analysis_json = (
            json.dumps(req.analysis, ensure_ascii=False)
            if req.analysis is not None
            else str(row["analysis_json"])
        )
        approved = int(req.approved) if req.approved is not None else int(row["approved"])
        now = int(time.time())

        conn.execute(
            """
            UPDATE chat_sessions
            SET title = ?, reply_text = ?, analysis_json = ?, approved = ?, updated_at = ?
            WHERE id = ? AND user_id = ?
            """,
            (title, reply_text, analysis_json, approved, now, chat_id, user_id),
        )
        conn.commit()
        updated = conn.execute(
            "SELECT * FROM chat_sessions WHERE id = ? AND user_id = ?",
            (chat_id, user_id),
        ).fetchone()
    return _row_to_chat(updated) if updated is not None else None


def delete_user_chat(user_id: int, chat_id: int) -> bool:
    init_auth_db()
    with _connect() as conn:
        cur = conn.execute(
            "DELETE FROM chat_sessions WHERE id = ? AND user_id = ?",
            (chat_id, user_id),
        )
        conn.commit()
        return cur.rowcount > 0
