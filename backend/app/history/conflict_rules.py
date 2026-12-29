"""Removal cue patterns and data-driven cross-topic conflict rules."""

import re
from typing import Optional

from app.contradictions import _canonical_item_phrase
from app.history.models import HistoryMessage, Requirement

# Removal cues (case-insensitive)
_REMOVAL_CUE_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        r"\b(?:remove|drop|cancel|scrap|forget\s+about)\s+(?:the\s+|a\s+|an\s+)?([a-z0-9][a-z0-9\s-]{1,40}?)(?=[.!?\n,;]|$)",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:no\s+longer\s+(?:need|want)|don'?t\s+need|do\s+not\s+need)\s+(?:the\s+|a\s+|an\s+)?([a-z0-9][a-z0-9\s-]{1,40}?)(?:\s+anymore)?(?=[.!?\n,;]|$)",
        re.IGNORECASE,
    ),
    re.compile(
        r"\breplace\s+(?:the\s+|a\s+|an\s+)?([a-z0-9][a-z0-9\s-]{1,35}?)\s+with\s+",
        re.IGNORECASE,
    ),
    re.compile(
        r"\binstead\s+of\s+(?:the\s+|a\s+|an\s+)?([a-z0-9][a-z0-9\s-]{1,35}?)(?=[.!?\n,;]|$)",
        re.IGNORECASE,
    ),
)

# Data-driven conflicting pairs (never auto-resolved)
CROSS_TOPIC_CONFLICT_PAIRS: tuple[dict[str, object], ...] = (
    {
        "id": "payments-excl-vs-req",
        "topic": "payments",
        "excl_terms": ("no online payments", "no payments", "no checkout", "no card payments", "without payments"),
        "req_terms": ("checkout", "card payments", "online ordering", "online payments", "stripe", "razorpay", "paypal", "upi", "payment"),
        "reason": "Earlier message excluded online payments, while later message requests payment/checkout features.",
    },
    {
        "id": "accounts-excl-vs-req",
        "topic": "accounts",
        "excl_terms": ("no login", "no logins", "no user accounts", "no accounts"),
        "req_terms": ("user accounts", "admin login", "admin panel", "login", "sign in", "user dashboard"),
        "reason": "Earlier message excluded user logins/accounts, while later message requests accounts or login.",
    },
    {
        "id": "platform-web-only-vs-mobile",
        "topic": "platform",
        "excl_terms": ("web only", "no mobile app", "website only"),
        "req_terms": ("ios", "android", "mobile app"),
        "reason": "Web-only scope conflicts with iOS or Android native app requirements.",
    },
    {
        "id": "arch-static-vs-dynamic",
        "topic": "hosting",
        "excl_terms": ("static site", "no backend", "no database"),
        "req_terms": ("user dashboard", "database", "user accounts", "admin panel"),
        "reason": "Static / no-backend constraint conflicts with features requiring server-side persistence.",
    },
)


def extract_removal_cues(messages: list[HistoryMessage]) -> list[tuple[str, str, str, int, int]]:
    """Return list of (canonical_phrase, exact_quote, message_id, start, end) from client messages."""
    found: list[tuple[str, str, str, int, int]] = []
    for msg in messages:
        for pat in _REMOVAL_CUE_PATTERNS:
            for hit in pat.finditer(msg.text):
                raw_slice = hit.group(0)
                lead = len(raw_slice) - len(raw_slice.lstrip())
                trail = len(raw_slice) - len(raw_slice.rstrip())
                start = hit.start() + lead
                end = hit.end() - trail
                exact_quote = msg.text[start:end]
                target_phrase = _canonical_item_phrase(hit.group(1))
                if target_phrase and exact_quote:
                    found.append((target_phrase, exact_quote, msg.id, start, end))
    return found


def match_removal_cue(
    req: Requirement,
    removal_cues: list[tuple[str, str, str, int, int]],
) -> Optional[tuple[str, str, int, int]]:
    """Return (removal_quote, message_id, start, end) if any removal cue targets req."""
    target_text = _canonical_item_phrase(req.quote or req.value or req.text)
    if not target_text:
        return None
    req_tokens = set(target_text.split())
    # Treat e.g. 'contact page' and 'contact form' cleanly if first distinctive stem matches
    req_core = {tok for tok in req_tokens if tok not in {"page", "form", "section"}}
    for cue_phrase, cue_quote, msg_id, start, end in removal_cues:
        cue_tokens = set(cue_phrase.split())
        if target_text == cue_phrase or cue_tokens.issubset(req_tokens) or req_tokens.issubset(cue_tokens):
            return cue_quote, msg_id, start, end
        cue_core = {tok for tok in cue_tokens if tok not in {"page", "form", "section"}}
        if req_core and cue_core and req_core == cue_core:
            return cue_quote, msg_id, start, end
    return None


def detect_cross_topic_conflict(
    before_req: Requirement,
    after_req: Requirement,
) -> Optional[str]:
    """Return plain-language conflict reason when a pair matches known incompatible requirements."""
    b_txt = f"{before_req.quote or ''} {before_req.value} {before_req.text}".lower()
    a_txt = f"{after_req.quote or ''} {after_req.value} {after_req.text}".lower()

    for rule in CROSS_TOPIC_CONFLICT_PAIRS:
        excl_terms: tuple[str, ...] = rule["excl_terms"]  # type: ignore[assignment]
        req_terms: tuple[str, ...] = rule["req_terms"]  # type: ignore[assignment]
        reason: str = str(rule["reason"])

        b_is_excl = before_req.label == "excluded" or any(t in b_txt for t in excl_terms)
        a_is_req = after_req.label != "excluded" and any(t in a_txt for t in req_terms)
        if b_is_excl and a_is_req and (before_req.label != "unclear" and after_req.label != "unclear"):
            return reason

        a_is_excl = after_req.label == "excluded" or any(t in a_txt for t in excl_terms)
        b_is_req = before_req.label != "excluded" and any(t in b_txt for t in req_terms)
        if a_is_excl and b_is_req and (before_req.label != "unclear" and after_req.label != "unclear"):
            return reason

    return None
