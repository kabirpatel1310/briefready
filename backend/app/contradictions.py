"""Contradiction detection and change tracking across client replies (Improvement 1)."""

import re
from typing import Any, Optional

from app.models import Change, ChangeValue, Claim, TopicType
from app.topics import ALL_TOPICS

_ALL_TOPICS_SET = frozenset(ALL_TOPICS)

_WORD_NUMBERS: dict[str, int] = {
    "one": 1,
    "two": 2,
    "three": 3,
    "four": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
    "nine": 9,
    "ten": 10,
    "eleven": 11,
    "twelve": 12,
}

_MONTHS: dict[str, int] = {
    "jan": 1,
    "january": 1,
    "feb": 2,
    "february": 2,
    "mar": 3,
    "march": 3,
    "apr": 4,
    "april": 4,
    "may": 5,
    "jun": 6,
    "june": 6,
    "jul": 7,
    "july": 7,
    "aug": 8,
    "august": 8,
    "sep": 9,
    "sept": 9,
    "september": 9,
    "oct": 10,
    "october": 10,
    "nov": 11,
    "november": 11,
    "dec": 12,
    "december": 12,
}


def parse_pages_value(text: str) -> Optional[str]:
    """Extract normalized page count integer string from text."""
    m = re.search(r"\b(\d+)\s*[-\s]?\s*pages?\b", text, re.IGNORECASE)
    if m:
        return str(int(m.group(1)))
    m_word = re.search(
        r"\b(" + "|".join(_WORD_NUMBERS.keys()) + r")\s*[-\s]?\s*pages?\b",
        text,
        re.IGNORECASE,
    )
    if m_word:
        return str(_WORD_NUMBERS[m_word.group(1).lower()])
    m_num = re.search(r"\b(\d+)\b", text)
    if m_num:
        return str(int(m_num.group(1)))
    return None


def parse_deadline_value(text: str) -> Optional[str]:
    """Normalize simple date strings (e.g. '15 Jan' and 'January 15' -> '01-15')."""
    m_iso = re.search(r"\b(\d{4})-(\d{1,2})-(\d{1,2})\b", text)
    if m_iso:
        return f"{int(m_iso.group(1)):04d}-{int(m_iso.group(2)):02d}-{int(m_iso.group(3)):02d}"

    month_pat = "|".join(_MONTHS.keys())
    m_dmy = re.search(rf"\b(\d{{1,2}})\s+({month_pat})(?:\s+(\d{{4}}))?\b", text, re.IGNORECASE)
    if m_dmy:
        day = int(m_dmy.group(1))
        month = _MONTHS[m_dmy.group(2).lower()]
        year = m_dmy.group(3)
        return f"{year}-{month:02d}-{day:02d}" if year else f"{month:02d}-{day:02d}"

    m_mdy = re.search(rf"\b({month_pat})\s+(\d{{1,2}})(?:,?\s+(\d{{4}}))?\b", text, re.IGNORECASE)
    if m_mdy:
        month = _MONTHS[m_mdy.group(1).lower()]
        day = int(m_mdy.group(2))
        year = m_mdy.group(3)
        return f"{year}-{month:02d}-{day:02d}" if year else f"{month:02d}-{day:02d}"

    return None


def parse_budget_value(text: str) -> Optional[str]:
    """Normalize currency amount (handles '₹20,000', '$500', '25k')."""
    m = re.search(r"(\d[\d,]*(?:\.\d+)?)\s*(k)?", text, re.IGNORECASE)
    if not m:
        return None
    raw_num = float(m.group(1).replace(",", ""))
    if m.group(2):
        raw_num *= 1000
    return str(int(raw_num)) if raw_num.is_integer() else f"{raw_num:.2f}"


def normalize_topic_value(topic: str, quote: str, text: str = "") -> str:
    """Return a canonical comparable value for a claim on a given topic."""
    combined = f"{quote} {text}".strip()
    if topic == "pages":
        parsed = parse_pages_value(quote) or parse_pages_value(combined)
        if parsed is not None:
            return parsed
    elif topic == "deadline":
        parsed = parse_deadline_value(quote) or parse_deadline_value(combined)
        if parsed is not None:
            return parsed
    elif topic == "budget":
        parsed = parse_budget_value(quote) or parse_budget_value(combined)
        if parsed is not None:
            return parsed
    return " ".join(quote.lower().split())


def _extract_previous_state(
    previous: dict[str, Any],
) -> tuple[dict[TopicType, dict[str, Any]], dict[TopicType, dict[str, Any]], set[TopicType]]:
    """Index previous response claims, exclusions, and missing topics."""
    prev_claims: dict[TopicType, dict[str, Any]] = {}
    prev_excluded: dict[TopicType, dict[str, Any]] = {}
    prev_missing: set[TopicType] = set()

    for row in previous.get("claims", []) or []:
        if not isinstance(row, dict):
            continue
        topic = row.get("topic")
        if topic in _ALL_TOPICS_SET and topic not in prev_claims:
            prev_claims[topic] = row  # type: ignore[index]

    for row in previous.get("excluded", []) or []:
        if not isinstance(row, dict):
            continue
        topic = row.get("topic")
        if topic in _ALL_TOPICS_SET and topic not in prev_excluded:
            prev_excluded[topic] = row  # type: ignore[index]

    for row in previous.get("missing", []) or []:
        if not isinstance(row, dict):
            continue
        topic = row.get("topic")
        if topic in _ALL_TOPICS_SET:
            prev_missing.add(topic)  # type: ignore[arg-type]

    return prev_claims, prev_excluded, prev_missing


def detect_changes(
    previous: Optional[dict[str, Any]],
    reply_claims: list[Claim],
    reply_excluded: list[Claim],
) -> list[Change]:
    """Compare client reply claims/exclusions against previous analysis by topic."""
    if not previous or not isinstance(previous, dict):
        return []

    prev_claims, prev_excluded, prev_missing = _extract_previous_state(previous)
    changes: list[Change] = []
    seen_topics: set[TopicType] = set()

    # 1. Check reply excluded items against previous confirmed/unclear claims
    for excl in reply_excluded:
        topic = excl.topic
        if topic in seen_topics:
            continue
        if topic in prev_claims:
            old_row = prev_claims[topic]
            seen_topics.add(topic)
            changes.append(
                Change(
                    topic=topic,
                    type="contradiction",
                    old=ChangeValue(
                        value=str(old_row.get("quote") or old_row.get("text") or ""),
                        quote=old_row.get("quote"),
                    ),
                    new=ChangeValue(value=excl.quote, quote=excl.quote),
                    resolution=None,
                )
            )
        elif topic not in prev_excluded:
            seen_topics.add(topic)
            changes.append(
                Change(
                    topic=topic,
                    type="update" if topic in prev_missing else "new_info",
                    old=ChangeValue(value="To be confirmed", quote=None)
                    if topic in prev_missing
                    else None,
                    new=ChangeValue(value=excl.quote, quote=excl.quote),
                    resolution=None,
                )
            )

    # 2. Check reply confirmed/unclear claims against previous state
    for claim in reply_claims:
        topic = claim.topic
        if topic in seen_topics:
            continue

        # Excluded before, now requested -> contradiction
        if topic in prev_excluded:
            old_row = prev_excluded[topic]
            seen_topics.add(topic)
            changes.append(
                Change(
                    topic=topic,
                    type="contradiction",
                    old=ChangeValue(
                        value=str(old_row.get("quote") or old_row.get("text") or ""),
                        quote=old_row.get("quote"),
                    ),
                    new=ChangeValue(value=claim.quote, quote=claim.quote),
                    resolution=None,
                )
            )
            continue

        if topic in prev_claims:
            old_row = prev_claims[topic]
            old_label = str(old_row.get("label", "unclear"))
            old_quote = str(old_row.get("quote") or "")
            old_text = str(old_row.get("text") or "")

            # Unclear before -> clearer or confirmed now -> update
            if old_label == "unclear":
                if normalize_topic_value(topic, old_quote, old_text) != normalize_topic_value(
                    topic, claim.quote, claim.text
                ):
                    seen_topics.add(topic)
                    changes.append(
                        Change(
                            topic=topic,
                            type="update",
                            old=ChangeValue(value=old_quote or old_text, quote=old_quote or None),
                            new=ChangeValue(value=claim.quote, quote=claim.quote),
                            resolution=None,
                        )
                    )
                continue

            # Both confirmed (or previously confirmed, now different)
            old_norm = normalize_topic_value(topic, old_quote, old_text)
            new_norm = normalize_topic_value(topic, claim.quote, claim.text)
            if old_norm != new_norm:
                seen_topics.add(topic)
                changes.append(
                    Change(
                        topic=topic,
                        type="contradiction",
                        old=ChangeValue(value=old_quote or old_text, quote=old_quote or None),
                        new=ChangeValue(value=claim.quote, quote=claim.quote),
                        resolution=None,
                    )
                )
            continue

        if topic in prev_missing:
            seen_topics.add(topic)
            changes.append(
                Change(
                    topic=topic,
                    type="update",
                    old=ChangeValue(value="To be confirmed", quote=None),
                    new=ChangeValue(value=claim.quote, quote=claim.quote),
                    resolution=None,
                )
            )
            continue

        seen_topics.add(topic)
        changes.append(
            Change(
                topic=topic,
                type="new_info",
                old=None,
                new=ChangeValue(value=claim.quote, quote=claim.quote),
                resolution=None,
            )
        )

    return changes
