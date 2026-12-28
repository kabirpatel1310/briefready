"""Share store supporting SQLite (local/tests) and Postgres (when SQLAlchemy + DATABASE_URL configured)."""

import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable, Literal, Optional

from pydantic import BaseModel, Field, field_validator

_DEFAULT_SHARES_DB = Path(__file__).resolve().parents[1] / "data" / "briefready_shares.db"
_CONTROL_RE = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")

ExpiryChoice = Literal["1h", "24h", "7d", "30d"]
_EXPIRY_DELTAS: dict[str, timedelta] = {
    "1h": timedelta(hours=1),
    "24h": timedelta(hours=24),
    "7d": timedelta(days=7),
    "30d": timedelta(days=30),
}

MAX_SHARE_PAYLOAD_BYTES = 200 * 1024
_WRITE_LOCK = threading.Lock()
_REQUEST_COUNTER = 0
_CLOCK_FN: Optional[Callable[[], datetime]] = None


def set_clock_for_tests(fn: Optional[Callable[[], datetime]]) -> None:
    """Allow unit tests to freeze or advance UTC time cleanly."""
    global _CLOCK_FN
    _CLOCK_FN = fn


def _now_utc() -> datetime:
    if _CLOCK_FN is not None:
        return _CLOCK_FN()
    return datetime.now(timezone.utc)


def _iso_utc(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _parse_iso(ts: str) -> datetime:
    normalized = ts.strip()
    if normalized.endswith("Z"):
        normalized = normalized[:-1] + "+00:00"
    return datetime.fromisoformat(normalized).astimezone(timezone.utc)


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _strip_controls(text: str) -> str:
    return _CONTROL_RE.sub("", text).strip()


class ShareVisibility(BaseModel):
    """Per-section and per-field redaction controls enforced on the server."""

    evidence_quotes: bool = True
    original_wording: bool = False
    open_questions: bool = True
    exclusions: bool = True
    change_history: bool = False
    hidden_fields: list[str] = Field(default_factory=list, max_length=20)


class ShareCreateRequest(BaseModel):
    """POST /shares input payload."""

    snapshot: dict[str, Any]
    version_label: str = Field(default="v1", min_length=1, max_length=32)
    status: Literal["draft", "approved"] = "draft"
    visibility: ShareVisibility = Field(default_factory=ShareVisibility)
    expires_in: ExpiryChoice = "7d"
    label: str = Field(default="", max_length=120)

    @field_validator("label")
    @classmethod
    def clean_label(cls, value: str) -> str:
        return _strip_controls(value)


class ShareExtendRequest(BaseModel):
    """POST /shares/{id}/extend input payload."""

    expires_in: ExpiryChoice = "7d"


class ShareSupersedeRequest(BaseModel):
    """POST /shares/{id}/supersede input payload."""

    new_token: str = Field(..., min_length=16, max_length=128)


class ShareLookupRequest(BaseModel):
    """POST /shares/lookup input payload."""

    manage_tokens: list[str] = Field(default_factory=list, max_length=50)


class ReviewComment(BaseModel):
    """Single item-scoped comment from a client on a shared brief."""

    item: str = Field(..., min_length=1, max_length=80)
    text: str = Field(..., min_length=1, max_length=500)

    @field_validator("item", "text")
    @classmethod
    def sanitize_plain_text(cls, value: str) -> str:
        cleaned = _strip_controls(value)
        if not cleaned:
            raise ValueError("Comment fields must contain non-empty text.")
        return cleaned


class ShareReviewRequest(BaseModel):
    """POST /shares/{token}/review input payload."""

    decision: Literal["approve", "request_changes"]
    name: Optional[str] = Field(default=None, max_length=80)
    comments: list[ReviewComment] = Field(default_factory=list, max_length=10)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = _strip_controls(value)
        return cleaned or None


def _is_topic_hidden(topic: str, hidden_lower: set[str], hidden_topics: set[str]) -> bool:
    t_lower = topic.strip().lower()
    if not t_lower:
        return False
    norm = t_lower.replace(" ", "_")
    base = norm[5:] if norm.startswith("excl_") else norm
    return (
        t_lower in hidden_lower
        or norm in hidden_topics
        or base in hidden_topics
        or norm.replace("_", " ") in hidden_lower
    )


def apply_visibility(snapshot: dict[str, Any], visibility: ShareVisibility) -> dict[str, Any]:
    """Redact hidden sections, quotes, original text, and fields BEFORE persisting."""
    filtered = json.loads(json.dumps(snapshot))
    hidden_lower = {h.strip().lower() for h in visibility.hidden_fields if h.strip()}
    hidden_topics = {h.replace(" ", "_") for h in hidden_lower}
    hide_deliverables = bool({"deliverable", "deliverables", "features", "feature", "checklist"} & hidden_topics)

    # 1. Original wording (default off): strip client messages and source spans
    if not visibility.original_wording:
        filtered["messages"] = []
        for req in filtered.get("requirements", []) or []:
            if isinstance(req, dict):
                req.pop("source_message", None)
                req.pop("start", None)
                req.pop("end", None)
        for claim_list_key in ("claims", "excluded"):
            for item in filtered.get(claim_list_key, []) or []:
                if isinstance(item, dict):
                    item.pop("start", None)
                    item.pop("end", None)

    # 2. Filter hidden fields & quotes from requirements
    cleaned_reqs: list[dict[str, Any]] = []
    for req in filtered.get("requirements", []) or []:
        if not isinstance(req, dict):
            continue
        topic = str(req.get("topic", ""))
        if _is_topic_hidden(topic, hidden_lower, hidden_topics):
            continue
        if not visibility.exclusions and req.get("label") == "excluded":
            continue
        if not visibility.evidence_quotes:
            req["quote"] = None
            req.pop("start", None)
            req.pop("end", None)
        cleaned_reqs.append(req)
    filtered["requirements"] = cleaned_reqs

    # Also filter top-level claims / excluded / missing if snapshot carries them
    if isinstance(filtered.get("claims"), list):
        kept_claims: list[dict[str, Any]] = []
        for c in filtered["claims"]:
            if not isinstance(c, dict):
                continue
            if _is_topic_hidden(str(c.get("topic", "")), hidden_lower, hidden_topics):
                continue
            if not visibility.evidence_quotes:
                c["quote"] = ""
                c.pop("start", None)
                c.pop("end", None)
            kept_claims.append(c)
        filtered["claims"] = kept_claims

    if not visibility.exclusions:
        if isinstance(filtered.get("excluded"), list):
            filtered["excluded"] = []
    elif isinstance(filtered.get("excluded"), list):
        kept_excl_claims: list[dict[str, Any]] = []
        for c in filtered["excluded"]:
            if not isinstance(c, dict):
                continue
            if _is_topic_hidden(str(c.get("topic", "")), hidden_lower, hidden_topics):
                continue
            if not visibility.evidence_quotes:
                c["quote"] = ""
                c.pop("start", None)
                c.pop("end", None)
            kept_excl_claims.append(c)
        filtered["excluded"] = kept_excl_claims

    if isinstance(filtered.get("missing"), list):
        filtered["missing"] = [
            m
            for m in filtered["missing"]
            if isinstance(m, dict)
            and not _is_topic_hidden(str(m.get("topic", "")), hidden_lower, hidden_topics)
        ]

    # 3. Filter brief fields, deliverables checklist, exclusions, needs_clarification
    brief = filtered.get("brief")
    if isinstance(brief, dict):
        if isinstance(brief.get("fields"), list):
            kept_fields: list[dict[str, Any]] = []
            for f in brief["fields"]:
                if not isinstance(f, dict):
                    continue
                fname = str(f.get("name", ""))
                if _is_topic_hidden(fname, hidden_lower, hidden_topics):
                    continue
                if not visibility.evidence_quotes:
                    f["quote"] = None
                kept_fields.append(f)
            brief["fields"] = kept_fields

        for ck_key in ("checklist", "manual_checklist"):
            if isinstance(brief.get(ck_key), list):
                if hide_deliverables:
                    brief[ck_key] = []
                else:
                    kept_ck: list[Any] = []
                    for item in brief[ck_key]:
                        if isinstance(item, dict):
                            item_topic = str(item.get("topic", ""))
                            if item_topic and _is_topic_hidden(item_topic, hidden_lower, hidden_topics):
                                continue
                            if not visibility.evidence_quotes:
                                item["quote"] = None
                        kept_ck.append(item)
                    brief[ck_key] = kept_ck

        if not visibility.exclusions:
            brief["exclusions"] = []
        elif isinstance(brief.get("exclusions"), list):
            kept_ex: list[dict[str, Any]] = []
            for ex in brief["exclusions"]:
                if not isinstance(ex, dict):
                    continue
                etopic = str(ex.get("topic", ""))
                if _is_topic_hidden(etopic, hidden_lower, hidden_topics):
                    continue
                if not visibility.evidence_quotes:
                    ex["quote"] = ""
                kept_ex.append(ex)
            brief["exclusions"] = kept_ex

        if not visibility.open_questions:
            brief["needs_clarification"] = []
        elif isinstance(brief.get("needs_clarification"), list):
            brief["needs_clarification"] = [
                nc
                for nc in brief["needs_clarification"]
                if isinstance(nc, dict)
                and not _is_topic_hidden(str(nc.get("topic", "")), hidden_lower, hidden_topics)
            ]

    # 4. Open questions list
    if not visibility.open_questions:
        filtered["questions"] = []
    elif isinstance(filtered.get("questions"), list):
        filtered["questions"] = [
            q
            for q in filtered["questions"]
            if isinstance(q, dict)
            and not _is_topic_hidden(str(q.get("topic", "")), hidden_lower, hidden_topics)
        ]

    # 5. Change history / resolutions
    if not visibility.change_history:
        filtered["resolutions"] = []
        filtered["changes"] = []
    else:
        for ch_key in ("resolutions", "changes"):
            if isinstance(filtered.get(ch_key), list):
                kept_ch: list[dict[str, Any]] = []
                for entry in filtered[ch_key]:
                    if not isinstance(entry, dict):
                        continue
                    e_topic = str(entry.get("topic") or str(entry.get("key", "")).split(":", 1)[0])
                    if e_topic and _is_topic_hidden(e_topic, hidden_lower, hidden_topics):
                        continue
                    kept_ch.append(entry)
                filtered[ch_key] = kept_ch

    # 6. Derived dependency graph, critical path, and risks (if included on snapshot)
    removed_node_ids: set[str] = set()
    dep_graph = filtered.get("dependency_graph")
    if isinstance(dep_graph, dict):
        kept_nodes: list[dict[str, Any]] = []
        for node in dep_graph.get("nodes", []) or []:
            if not isinstance(node, dict):
                continue
            nid = str(node.get("id", ""))
            nstate = str(node.get("state", ""))
            nkind = str(node.get("kind", ""))
            if not visibility.exclusions and nstate == "excluded":
                removed_node_ids.add(nid)
                continue
            if _is_topic_hidden(nid, hidden_lower, hidden_topics):
                removed_node_ids.add(nid)
                continue
            if hide_deliverables and nkind == "feature" and "features" in hidden_topics:
                removed_node_ids.add(nid)
                continue
            if not visibility.evidence_quotes:
                node["quote"] = None
                node["implied_by"] = None
            kept_nodes.append(node)
        kept_ids = {str(n.get("id", "")) for n in kept_nodes}
        dep_graph["nodes"] = kept_nodes
        if isinstance(dep_graph.get("edges"), list):
            dep_graph["edges"] = [
                edge
                for edge in dep_graph["edges"]
                if isinstance(edge, dict)
                and str(edge.get("from", "")) in kept_ids
                and str(edge.get("to", "")) in kept_ids
            ]

    if isinstance(filtered.get("critical_path"), list):
        filtered["critical_path"] = [
            cp
            for cp in filtered["critical_path"]
            if isinstance(cp, dict)
            and not _is_topic_hidden(str(cp.get("topic", "")), hidden_lower, hidden_topics)
            and str(cp.get("topic", "")) not in removed_node_ids
        ]

    if isinstance(filtered.get("risks"), list):
        kept_risks: list[dict[str, Any]] = []
        for risk in filtered["risks"]:
            if not isinstance(risk, dict):
                continue
            rid = str(risk.get("id", ""))
            if rid and (_is_topic_hidden(rid, hidden_lower, hidden_topics) or rid in removed_node_ids):
                continue
            if not visibility.evidence_quotes:
                risk["quotes"] = []
            kept_risks.append(risk)
        filtered["risks"] = kept_risks

    # 7. Readiness checklist & decision receipts redaction
    readiness = filtered.get("readiness")
    if isinstance(readiness, dict):
        for r_key in ("items", "blockers"):
            if isinstance(readiness.get(r_key), list):
                kept_r: list[dict[str, Any]] = []
                for row in readiness[r_key]:
                    if not isinstance(row, dict):
                        continue
                    r_topic = str(row.get("linked_topic") or "")
                    if r_topic and _is_topic_hidden(r_topic, hidden_lower, hidden_topics):
                        continue
                    if not visibility.open_questions and row.get("kind") in (
                        "open_high_priority_question",
                        "missing_essential",
                    ):
                        continue
                    if not visibility.evidence_quotes:
                        row["quote"] = None
                    kept_r.append(row)
                readiness[r_key] = kept_r

    if not visibility.change_history:
        filtered.pop("decision_receipts", None)
        filtered.pop("decision_receipt", None)
    else:
        for rec_list_key in ("decision_receipts",):
            if isinstance(filtered.get(rec_list_key), list):
                kept_recs: list[dict[str, Any]] = []
                for rec in filtered[rec_list_key]:
                    if not isinstance(rec, dict):
                        continue
                    r_topic = str(rec.get("topic") or str(rec.get("key", "")).split(":", 1)[0])
                    if r_topic and _is_topic_hidden(r_topic, hidden_lower, hidden_topics):
                        continue
                    if not visibility.evidence_quotes:
                        rec["original_quote"] = None
                        rec["reply_quote"] = None
                    if not visibility.original_wording:
                        rec.pop("original_source_message", None)
                        rec.pop("original_start", None)
                        rec.pop("original_end", None)
                        rec.pop("reply_source_message", None)
                        rec.pop("reply_start", None)
                        rec.pop("reply_end", None)
                    kept_recs.append(rec)
                filtered[rec_list_key] = kept_recs

    return filtered


def _get_db_path() -> Path:
    custom = os.getenv("SHARES_DB_PATH", "").strip()
    if custom:
        return Path(custom)
    return _DEFAULT_SHARES_DB


def _connect_sqlite() -> sqlite3.Connection:
    db_path = _get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=15.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    return conn


def init_share_store() -> None:
    """Create the shares table if absent."""
    with _WRITE_LOCK:
        conn = _connect_sqlite()
        try:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS shares (
                    id TEXT PRIMARY KEY,
                    token_hash TEXT UNIQUE NOT NULL,
                    manage_hash TEXT UNIQUE NOT NULL,
                    snapshot_json TEXT NOT NULL,
                    version_label TEXT NOT NULL,
                    status TEXT NOT NULL,
                    visibility_json TEXT NOT NULL,
                    label TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    expires_at TEXT NOT NULL,
                    revoked_at TEXT,
                    view_count INTEGER NOT NULL DEFAULT 0,
                    superseded_by TEXT,
                    review_state TEXT NOT NULL DEFAULT 'none',
                    review_json TEXT NOT NULL DEFAULT '{}'
                )
                """
            )
            conn.commit()
        finally:
            conn.close()


def purge_expired_shares() -> int:
    """Delete expired share records whose TTL has passed."""
    now_iso = _iso_utc(_now_utc())
    with _WRITE_LOCK:
        conn = _connect_sqlite()
        try:
            rows = conn.execute("SELECT id, expires_at FROM shares").fetchall()
            expired_ids = [
                r["id"]
                for r in rows
                if _parse_iso(str(r["expires_at"])) <= _parse_iso(now_iso)
            ]
            if expired_ids:
                placeholders = ",".join("?" for _ in expired_ids)
                conn.execute(f"DELETE FROM shares WHERE id IN ({placeholders})", expired_ids)
                conn.commit()
            return len(expired_ids)
        except sqlite3.OperationalError:
            return 0
        finally:
            conn.close()


def _maybe_periodic_purge() -> None:
    global _REQUEST_COUNTER
    _REQUEST_COUNTER += 1
    if _REQUEST_COUNTER % 100 == 0:
        purge_expired_shares()


def create_share(req: ShareCreateRequest) -> dict[str, Any]:
    """Store redacted snapshot with hashed public + management tokens."""
    init_share_store()
    raw_bytes = len(json.dumps(req.snapshot, ensure_ascii=False).encode("utf-8"))
    if raw_bytes > MAX_SHARE_PAYLOAD_BYTES:
        raise ValueError("Snapshot payload exceeds 200 KB limit.")

    filtered_snapshot = apply_visibility(req.snapshot, req.visibility)
    share_id = secrets.token_hex(8)
    public_token = secrets.token_urlsafe(24)
    manage_token = secrets.token_urlsafe(32)
    now = _now_utc()
    expires_at = now + _EXPIRY_DELTAS[req.expires_in]

    with _WRITE_LOCK:
        conn = _connect_sqlite()
        try:
            conn.execute(
                """
                INSERT INTO shares (
                    id, token_hash, manage_hash, snapshot_json, version_label, status,
                    visibility_json, label, created_at, expires_at, revoked_at, view_count,
                    superseded_by, review_state, review_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, NULL, 'none', '{}')
                """,
                (
                    share_id,
                    _hash_token(public_token),
                    _hash_token(manage_token),
                    json.dumps(filtered_snapshot, ensure_ascii=False),
                    req.version_label,
                    req.status,
                    req.visibility.model_dump_json(),
                    req.label,
                    _iso_utc(now),
                    _iso_utc(expires_at),
                ),
            )
            conn.commit()
        finally:
            conn.close()

    return {
        "share_id": share_id,
        "token": public_token,
        "manage_token": manage_token,
        "expires_at": _iso_utc(expires_at),
    }


def _ensure_not_expired_or_revoked(row: sqlite3.Row) -> None:
    if row["revoked_at"] is not None:
        raise LookupError("unavailable")
    if _parse_iso(str(row["expires_at"])) <= _now_utc():
        raise LookupError("unavailable")


def fetch_share_by_token(token: str) -> Optional[dict[str, Any]]:
    """Fetch filtered snapshot for public token; raises LookupError on expired/revoked, None on unknown."""
    _maybe_periodic_purge()
    init_share_store()
    tok_hash = _hash_token(token)
    with _WRITE_LOCK:
        conn = _connect_sqlite()
        try:
            row = conn.execute("SELECT * FROM shares WHERE token_hash = ?", (tok_hash,)).fetchone()
            if row is None or not hmac.compare_digest(str(row["token_hash"]), tok_hash):
                return None
            _ensure_not_expired_or_revoked(row)
            new_views = int(row["view_count"]) + 1
            conn.execute("UPDATE shares SET view_count = ? WHERE id = ?", (new_views, row["id"]))
            conn.commit()
        finally:
            conn.close()

    review_data = json.loads(str(row["review_json"] or "{}"))
    superseded_by = row["superseded_by"]
    return {
        "snapshot": json.loads(str(row["snapshot_json"])),
        "status": row["status"],
        "version_label": row["version_label"],
        "label": row["label"],
        "expires_at": row["expires_at"],
        "superseded": bool(superseded_by),
        "superseded_by": superseded_by,
        "review": {
            "state": row["review_state"],
            "name": review_data.get("name"),
            "comments": review_data.get("comments", []),
            "updated_at": review_data.get("updated_at"),
        },
    }


def submit_share_review(token: str, review: ShareReviewRequest) -> Optional[dict[str, Any]]:
    """Record client approval or change request on an active, non-superseded share."""
    init_share_store()
    tok_hash = _hash_token(token)
    new_state = "approved" if review.decision == "approve" else "changes"
    now_iso = _iso_utc(_now_utc())
    review_payload = {
        "name": review.name,
        "comments": [c.model_dump() for c in review.comments],
        "updated_at": now_iso,
    }

    with _WRITE_LOCK:
        conn = _connect_sqlite()
        try:
            row = conn.execute("SELECT * FROM shares WHERE token_hash = ?", (tok_hash,)).fetchone()
            if row is None or not hmac.compare_digest(str(row["token_hash"]), tok_hash):
                return None
            _ensure_not_expired_or_revoked(row)
            if row["superseded_by"]:
                raise PermissionError("Share has been superseded by a newer version.")
            conn.execute(
                "UPDATE shares SET review_state = ?, review_json = ? WHERE id = ?",
                (new_state, json.dumps(review_payload, ensure_ascii=False), row["id"]),
            )
            conn.commit()
        finally:
            conn.close()

    return {
        "state": new_state,
        "name": review.name,
        "comments": review_payload["comments"],
        "updated_at": now_iso,
    }


def _verify_manage_row(conn: sqlite3.Connection, share_id: str, manage_token: str) -> sqlite3.Row:
    if not manage_token:
        raise PermissionError("Missing X-Manage-Token header.")
    row = conn.execute("SELECT * FROM shares WHERE id = ?", (share_id,)).fetchone()
    if row is None:
        raise FileNotFoundError("Share not found.")
    provided_hash = _hash_token(manage_token)
    if not hmac.compare_digest(str(row["manage_hash"]), provided_hash):
        raise PermissionError("Invalid X-Manage-Token.")
    return row


def revoke_share(share_id: str, manage_token: str) -> dict[str, Any]:
    """Revoke share and immediately delete snapshot_json."""
    init_share_store()
    now_iso = _iso_utc(_now_utc())
    with _WRITE_LOCK:
        conn = _connect_sqlite()
        try:
            _verify_manage_row(conn, share_id, manage_token)
            conn.execute(
                "UPDATE shares SET revoked_at = ?, snapshot_json = '{}' WHERE id = ?",
                (now_iso, share_id),
            )
            conn.commit()
        finally:
            conn.close()
    return {"share_id": share_id, "revoked": True, "revoked_at": now_iso}


def extend_share(share_id: str, manage_token: str, expires_in: ExpiryChoice) -> dict[str, Any]:
    """Extend an active (non-revoked) share expiry."""
    init_share_store()
    new_expires = _iso_utc(_now_utc() + _EXPIRY_DELTAS[expires_in])
    with _WRITE_LOCK:
        conn = _connect_sqlite()
        try:
            row = _verify_manage_row(conn, share_id, manage_token)
            if row["revoked_at"] is not None:
                raise LookupError("Cannot extend a revoked share.")
            conn.execute("UPDATE shares SET expires_at = ? WHERE id = ?", (new_expires, share_id))
            conn.commit()
        finally:
            conn.close()
    return {"share_id": share_id, "expires_at": new_expires}


def supersede_share(share_id: str, manage_token: str, new_token: str) -> dict[str, Any]:
    """Mark an older share as superseded by a newer public token."""
    init_share_store()
    with _WRITE_LOCK:
        conn = _connect_sqlite()
        try:
            _verify_manage_row(conn, share_id, manage_token)
            conn.execute("UPDATE shares SET superseded_by = ? WHERE id = ?", (new_token, share_id))
            conn.commit()
        finally:
            conn.close()
    return {"share_id": share_id, "superseded_by": new_token}


def lookup_shares(manage_tokens: list[str]) -> list[dict[str, Any]]:
    """Return status metadata for shares owned by caller's manage_tokens (without snapshot text)."""
    init_share_store()
    if not manage_tokens:
        return []
    hashes = {_hash_token(t): t for t in manage_tokens if t.strip()}
    if not hashes:
        return []
    now = _now_utc()
    out: list[dict[str, Any]] = []
    with _WRITE_LOCK:
        conn = _connect_sqlite()
        try:
            placeholders = ",".join("?" for _ in hashes)
            rows = conn.execute(
                f"SELECT id, version_label, status, label, created_at, expires_at, revoked_at, view_count, superseded_by, review_state, review_json FROM shares WHERE manage_hash IN ({placeholders})",
                list(hashes.keys()),
            ).fetchall()
            for r in rows:
                expired = _parse_iso(str(r["expires_at"])) <= now
                review_data = json.loads(str(r["review_json"] or "{}"))
                state = (
                    "revoked"
                    if r["revoked_at"]
                    else "expired"
                    if expired
                    else "superseded"
                    if r["superseded_by"]
                    else "active"
                )
                out.append(
                    {
                        "share_id": r["id"],
                        "version_label": r["version_label"],
                        "status": r["status"],
                        "label": r["label"],
                        "created_at": r["created_at"],
                        "expires_at": r["expires_at"],
                        "state": state,
                        "view_count": int(r["view_count"]),
                        "superseded_by": r["superseded_by"],
                        "review": {
                            "state": r["review_state"],
                            "name": review_data.get("name"),
                            "comments": review_data.get("comments", []),
                            "updated_at": review_data.get("updated_at"),
                        },
                    }
                )
        finally:
            conn.close()
    return out
