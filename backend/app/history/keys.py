"""Deterministic requirement identity keys and value normalization."""

import re

from app.contradictions import (
    _canonical_item_phrase,
    parse_budget_value,
    parse_deadline_value,
    parse_pages_value,
)

SINGLE_VALUE_TOPICS: frozenset[str] = frozenset(
    {
        "deliverable",
        "goal",
        "audience",
        "pages",
        "content",
        "style",
        "deadline",
        "budget",
        "platform",
        "hosting",
        "maintenance",
        "definition_of_done",
    }
)

MULTI_ITEM_TOPICS: frozenset[str] = frozenset(
    {"features", "integrations", "exclusions", "payments", "accounts"}
)

_CANON_FILLER_RE = re.compile(r"\b(?:page|pages|system|feature)\b", re.IGNORECASE)


def canonical_item_key(topic: str, value: str, quote: str = "", text: str = "") -> str:
    """Build stable key for a requirement across versions."""
    t = topic.strip().lower()
    if t in SINGLE_VALUE_TOPICS:
        return t
    raw = quote.strip() or value.strip() or text.strip()
    phrase = _canonical_item_phrase(raw)
    # Normalize "contact page" and "contact form" gently without merging unrelated items
    if t in ("features", "exclusions") and phrase:
        return f"{t}:{phrase}"
    return t


_STYLE_FILLER_RE = re.compile(
    r"\b(?:style|theme|look|design|color|colour|palette|aesthetic|vibe|feel|with|a|an|the|in)\b",
    re.IGNORECASE,
)


def normalise_value(topic: str, text: str) -> str:
    """Normalize requirement values for deterministic comparison."""
    t = topic.strip().lower()
    if t == "pages":
        parsed = parse_pages_value(text)
        if parsed is not None:
            return parsed
    elif t == "deadline":
        parsed = parse_deadline_value(text)
        if parsed is not None:
            return parsed
    elif t == "budget":
        parsed = parse_budget_value(text)
        if parsed is not None:
            return parsed
    elif t == "style":
        cleaned = _STYLE_FILLER_RE.sub(" ", text.lower())
        cleaned = re.sub(r"[^a-z0-9\s-]", " ", cleaned)
        collapsed = " ".join(cleaned.split())
        if collapsed:
            return collapsed
    return " ".join(text.lower().split())
