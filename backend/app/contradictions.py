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
    "ek": 1,
    "do": 2,
    "teen": 3,
    "chaar": 4,
    "char": 4,
    "paanch": 5,
    "panch": 5,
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

    m_my = re.search(rf"\b({month_pat})\s+(\d{{4}})\b", text, re.IGNORECASE)
    if m_my:
        month = _MONTHS[m_my.group(1).lower()]
        year = m_my.group(2)
        return f"{year}-{month:02d}"

    word_pat = "|".join(_WORD_NUMBERS.keys())
    m_rel = re.search(
        rf"\b(?:in|within)?\s*(\d+|{word_pat})\s+(days?|weeks?|months?|hafte|hafta|din|mahine|mahina)(?:\s+(?:mein|tak|me))?\b",
        text,
        re.IGNORECASE,
    )
    if m_rel:
        raw_n = m_rel.group(1).lower()
        num = _WORD_NUMBERS.get(raw_n) if raw_n in _WORD_NUMBERS else int(raw_n)
        raw_unit = m_rel.group(2).lower().rstrip("s")
        unit_map = {"hafte": "week", "hafta": "week", "din": "day", "mahine": "month", "mahina": "month"}
        unit = unit_map.get(raw_unit, raw_unit)
        return f"rel:{num}:{unit}"

    return None


def _detect_currency(text: str) -> Optional[str]:
    """Identify canonical ISO currency code when explicitly present."""
    lower = text.lower()
    if "₹" in text or re.search(r"\b(?:inr|rs\.?)\b", lower):
        return "INR"
    if "$" in text or re.search(r"\busd\b", lower):
        return "USD"
    if "€" in text or re.search(r"\beur\b", lower):
        return "EUR"
    if "£" in text or re.search(r"\bgbp\b", lower):
        return "GBP"
    return None


def parse_budget_value(text: str) -> Optional[str]:
    """Normalize currency amount with currency tag (handles '₹20,000', '$20,000', '25k', '20 hazaar')."""
    m = re.search(r"(\d[\d,]*(?:\.\d+)?)\s*(k|hazaar|hazar|lakh)?", text, re.IGNORECASE)
    if not m:
        return None
    raw_num = float(m.group(1).replace(",", ""))
    suffix = (m.group(2) or "").lower()
    if suffix in ("k", "hazaar", "hazar"):
        raw_num *= 1000
    elif suffix == "lakh":
        raw_num *= 100000
    amount = str(int(raw_num)) if raw_num.is_integer() else f"{raw_num:.2f}"
    currency = _detect_currency(text)
    if not currency and suffix in ("hazaar", "hazar", "lakh"):
        currency = "INR"
    return f"{currency}:{amount}" if currency else amount


_NEG_PREFIX_RE = re.compile(
    r"^(?:no\s+need\s+for|no|not\s+(?:any|needed|required)?|without|don'?t\s+(?:need|want|include|add)|do\s+not\s+(?:need|want|include|add)|skip|exclude|excluding|excluded)\s+",
    re.IGNORECASE,
)
_ITEM_FILLER = frozenset({"a", "an", "the", "any", "with", "add", "including", "include", "use", "feature"})
_MULTI_ITEM_TOPICS: frozenset[TopicType] = frozenset({"features", "integrations", "platform"})


def _canonical_item_phrase(quote: str) -> str:
    cleaned = quote.strip().lower()
    cleaned = _NEG_PREFIX_RE.sub("", cleaned).strip()
    tokens = [tok for tok in re.findall(r"[a-z0-9-]+", cleaned) if tok not in _ITEM_FILLER]
    return " ".join(tokens) if tokens else " ".join(cleaned.split())


def _search_feature_signature(value: str) -> tuple[tuple[str, ...], tuple[str, ...]]:
    tokens = [token for token in value.split() if token not in {"and", "with"}]
    search_index = tokens.index("search")
    return tuple(tokens[:search_index]), tuple(tokens[search_index + 1 :])


def items_match_semantically(topic: TopicType, quote_a: str, quote_b: str) -> bool:
    """Return True if two claims/exclusions on the same topic refer to the same item."""
    if topic not in _MULTI_ITEM_TOPICS:
        return True
    canon_a = _canonical_item_phrase(quote_a)
    canon_b = _canonical_item_phrase(quote_b)
    if not canon_a or not canon_b:
        return False
    if canon_a == canon_b:
        return True
    if topic == "features" and ("search" in canon_a.split() or "search" in canon_b.split()):
        if "search" not in canon_a.split() or "search" not in canon_b.split():
            return False
        return _search_feature_signature(canon_a) == _search_feature_signature(canon_b)
    toks_a = set(canon_a.split())
    toks_b = set(canon_b.split())
    return bool(toks_a and toks_b and (toks_a.issubset(toks_b) or toks_b.issubset(toks_a)))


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
    if topic in _MULTI_ITEM_TOPICS:
        return _canonical_item_phrase(quote)
    return " ".join(quote.lower().split())


def _safe_str_or_none(value: Any) -> Optional[str]:
    if isinstance(value, str):
        return value
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return str(value)
    return None


def _extract_previous_state(
    previous: dict[str, Any],
) -> tuple[dict[TopicType, list[dict[str, Any]]], dict[TopicType, list[dict[str, Any]]], set[TopicType]]:
    """Index previous response claims, exclusions, and missing topics safely (resilient to malformed data)."""
    prev_claims: dict[TopicType, list[dict[str, Any]]] = {}
    prev_excluded: dict[TopicType, list[dict[str, Any]]] = {}
    prev_missing: set[TopicType] = set()

    raw_claims = previous.get("claims")
    if isinstance(raw_claims, list):
        for row in raw_claims:
            if not isinstance(row, dict):
                continue
            topic = row.get("topic")
            if isinstance(topic, str) and topic in _ALL_TOPICS_SET:
                sanitized = {
                    "topic": topic,
                    "label": str(row.get("label")) if isinstance(row.get("label"), str) else "unclear",
                    "quote": _safe_str_or_none(row.get("quote")) or "",
                    "text": _safe_str_or_none(row.get("text")) or "",
                }
                prev_claims.setdefault(topic, []).append(sanitized)  # type: ignore[arg-type]

    raw_excluded = previous.get("excluded")
    if isinstance(raw_excluded, list):
        for row in raw_excluded:
            if not isinstance(row, dict):
                continue
            topic = row.get("topic")
            if isinstance(topic, str) and topic in _ALL_TOPICS_SET:
                sanitized = {
                    "topic": topic,
                    "label": "excluded",
                    "quote": _safe_str_or_none(row.get("quote")) or "",
                    "text": _safe_str_or_none(row.get("text")) or "",
                }
                prev_excluded.setdefault(topic, []).append(sanitized)  # type: ignore[arg-type]

    raw_missing = previous.get("missing")
    if isinstance(raw_missing, list):
        for row in raw_missing:
            if not isinstance(row, dict):
                continue
            topic = row.get("topic")
            if isinstance(topic, str) and topic in _ALL_TOPICS_SET:
                prev_missing.add(topic)  # type: ignore[arg-type]

    return prev_claims, prev_excluded, prev_missing


_INTRA_CORRECTION_RE = re.compile(
    r"\b(?:actually|instead|wait|changed\s+to|updated\s+to|revised\s+to|but\s+(?:the\s+)?client(?:\s+says)?|however|contradict)\b",
    re.IGNORECASE,
)
_SUB_SCOPE_BUDGET_RE = re.compile(
    r"\b(?:ads|marketing|ad|media|hosting|maintenance|monthly|annual|yearly)\s+budget\b",
    re.IGNORECASE,
)


def detect_intra_request_conflicts(
    claims: list[Claim],
    excluded: list[Claim],
    clean_text: str = "",
) -> tuple[list[Claim], list[Change]]:
    """Detect conflicting statements within the same initial prompt.

    Never picks one value silently: conflicting scalar claims are downgraded to 'unclear'
    and surfaced as 'contradiction' changes so the user must resolve them.
    """
    changes: list[Change] = []
    conflicting_claim_ids: set[str] = set()
    scalar_conflict_topics: frozenset[TopicType] = frozenset({"pages", "deadline", "budget", "hosting", "maintenance"})

    def _is_instruction_guard(claim: Claim) -> bool:
        return "instruction-only" in claim.reason.lower()

    def _is_sub_scoped_budget(claim: Claim) -> bool:
        if claim.topic != "budget":
            return False
        window_start = max(0, claim.start - 25)
        snippet = clean_text[window_start : claim.end] if clean_text else f"{claim.quote} {claim.text}"
        return bool(_SUB_SCOPE_BUDGET_RE.search(snippet))

    def _has_correction_context(claim: Claim) -> bool:
        if not clean_text:
            return False
        window_start = max(0, claim.start - 45)
        return bool(_INTRA_CORRECTION_RE.search(clean_text[window_start : claim.end]))

    confirmed_by_topic: dict[TopicType, list[Claim]] = {}
    for c in claims:
        if c.label == "confirmed" and not _is_instruction_guard(c) and not _is_sub_scoped_budget(c):
            confirmed_by_topic.setdefault(c.topic, []).append(c)

    # 1. Conflicting scalar values (e.g. "June 2027" vs "August 2027")
    for topic in scalar_conflict_topics:
        c_list = confirmed_by_topic.get(topic, [])
        if len(c_list) < 2:
            continue
        first = c_list[0]
        first_norm = normalize_topic_value(topic, first.quote, first.text)
        distinct_other = next(
            (c for c in c_list[1:] if normalize_topic_value(topic, c.quote, c.text) != first_norm),
            None,
        )
        if distinct_other is not None and (topic == "deadline" or _has_correction_context(distinct_other)):
            for item in c_list:
                conflicting_claim_ids.add(item.id)
            changes.append(
                Change(
                    topic=topic,
                    type="contradiction",
                    old=ChangeValue(value=first.quote or first.text, quote=first.quote),
                    new=ChangeValue(
                        value=distinct_other.quote or distinct_other.text,
                        quote=distinct_other.quote,
                    ),
                    resolution=None,
                )
            )

    # 2. Same topic/item both confirmed AND explicitly excluded in the same prompt
    seen_excl_conflicts: set[tuple[str, str]] = set()
    for excl in excluded:
        c_list = confirmed_by_topic.get(excl.topic, [])
        for conf in c_list:
            if excl.topic in _MULTI_ITEM_TOPICS and not items_match_semantically(excl.topic, conf.quote, excl.quote):
                continue
            sig = (excl.topic, normalize_topic_value(excl.topic, excl.quote, excl.text) if excl.topic in _MULTI_ITEM_TOPICS else "__scalar__")
            if sig in seen_excl_conflicts:
                continue
            seen_excl_conflicts.add(sig)
            conflicting_claim_ids.add(conf.id)
            changes.append(
                Change(
                    topic=excl.topic,
                    type="contradiction",
                    old=ChangeValue(value=conf.quote or conf.text, quote=conf.quote),
                    new=ChangeValue(value=excl.quote or excl.text, quote=excl.quote),
                    resolution=None,
                )
            )

    # 3. Mandatory update overriding earlier optional mention (e.g. X11: "A blog is optional. A blog is now compulsory.")
    for c in claims:
        if c.label == "confirmed" and "Mandatory update overrides earlier optional mention:" in c.reason:
            detail = c.reason.split("Mandatory update overrides earlier optional mention:", 1)[1].strip()
            old_part, _, new_part = detail.partition("->")
            changes.append(
                Change(
                    topic=c.topic,
                    type="update",
                    old=ChangeValue(value=f"{old_part.strip()} (optional)", quote=old_part.strip() or None),
                    new=ChangeValue(value=new_part.strip() or c.quote, quote=c.quote),
                    resolution=None,
                )
            )

    if not conflicting_claim_ids:
        return claims, changes

    updated_claims: list[Claim] = []
    for c in claims:
        if c.id in conflicting_claim_ids and c.label == "confirmed":
            updated_claims.append(
                c.model_copy(
                    update={
                        "label": "unclear",
                        "reason": f"Conflicting statements in request require confirmation ({c.reason})",
                        "confidence": round(min(c.confidence, 0.7), 2),
                    }
                )
            )
        else:
            updated_claims.append(c)

    return updated_claims, changes


def detect_changes(
    previous: Optional[dict[str, Any]],
    reply_claims: list[Claim],
    reply_excluded: list[Claim],
) -> list[Change]:
    """Compare client reply claims/exclusions against previous analysis without losing multi-item entries."""
    if not previous or not isinstance(previous, dict):
        return []

    prev_claims, prev_excluded, prev_missing = _extract_previous_state(previous)
    changes: list[Change] = []
    seen_keys: set[tuple[TopicType, str, str]] = set()

    # 1. Check reply excluded items against previous claims/exclusions
    for excl in reply_excluded:
        topic = excl.topic
        dedup_val = normalize_topic_value(topic, excl.quote, excl.text) if topic in _MULTI_ITEM_TOPICS else "__scalar__"
        dedup_key = (topic, "excl", dedup_val)
        if dedup_key in seen_keys:
            continue

        prev_claim_list = prev_claims.get(topic, [])
        prev_excl_list = prev_excluded.get(topic, [])

        if topic in _MULTI_ITEM_TOPICS:
            matched_old = next(
                (row for row in prev_claim_list if items_match_semantically(topic, str(row.get("quote") or ""), excl.quote)),
                None,
            )
            already_excluded = any(
                items_match_semantically(topic, str(row.get("quote") or ""), excl.quote)
                for row in prev_excl_list
            )
            if matched_old is not None:
                seen_keys.add(dedup_key)
                changes.append(
                    Change(
                        topic=topic,
                        type="contradiction",
                        old=ChangeValue(
                            value=str(matched_old.get("quote") or matched_old.get("text") or ""),
                            quote=_safe_str_or_none(matched_old.get("quote")),
                        ),
                        new=ChangeValue(value=excl.quote, quote=excl.quote),
                        resolution=None,
                    )
                )
            elif not already_excluded:
                seen_keys.add(dedup_key)
                changes.append(
                    Change(
                        topic=topic,
                        type="update" if topic in prev_missing else "new_info",
                        old=ChangeValue(value="To be confirmed", quote=None) if topic in prev_missing else None,
                        new=ChangeValue(value=excl.quote, quote=excl.quote),
                        resolution=None,
                    )
                )
            continue

        if prev_claim_list:
            old_row = prev_claim_list[0]
            seen_keys.add(dedup_key)
            changes.append(
                Change(
                    topic=topic,
                    type="contradiction",
                    old=ChangeValue(
                        value=str(old_row.get("quote") or old_row.get("text") or ""),
                        quote=_safe_str_or_none(old_row.get("quote")),
                    ),
                    new=ChangeValue(value=excl.quote, quote=excl.quote),
                    resolution=None,
                )
            )
        elif not prev_excl_list:
            seen_keys.add(dedup_key)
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
        dedup_val = normalize_topic_value(topic, claim.quote, claim.text) if topic in _MULTI_ITEM_TOPICS else "__scalar__"
        dedup_key = (topic, "claim", dedup_val)
        if dedup_key in seen_keys:
            continue

        prev_claim_list = prev_claims.get(topic, [])
        prev_excl_list = prev_excluded.get(topic, [])

        if topic in _MULTI_ITEM_TOPICS:
            matched_excl = next(
                (row for row in prev_excl_list if items_match_semantically(topic, str(row.get("quote") or ""), claim.quote)),
                None,
            )
            if matched_excl is not None:
                seen_keys.add(dedup_key)
                changes.append(
                    Change(
                        topic=topic,
                        type="contradiction",
                        old=ChangeValue(
                            value=str(matched_excl.get("quote") or matched_excl.get("text") or ""),
                            quote=_safe_str_or_none(matched_excl.get("quote")),
                        ),
                        new=ChangeValue(value=claim.quote, quote=claim.quote),
                        resolution=None,
                    )
                )
                continue

            already_present = any(
                items_match_semantically(topic, str(row.get("quote") or ""), claim.quote)
                for row in prev_claim_list
            )
            if not already_present:
                seen_keys.add(dedup_key)
                changes.append(
                    Change(
                        topic=topic,
                        type="update" if (topic in prev_missing or prev_claim_list) else "new_info",
                        old=ChangeValue(value="To be confirmed", quote=None) if topic in prev_missing else None,
                        new=ChangeValue(value=claim.quote, quote=claim.quote),
                        resolution=None,
                    )
                )
            continue

        # Excluded before, now requested -> contradiction
        if prev_excl_list:
            old_row = prev_excl_list[0]
            seen_keys.add(dedup_key)
            changes.append(
                Change(
                    topic=topic,
                    type="contradiction",
                    old=ChangeValue(
                        value=str(old_row.get("quote") or old_row.get("text") or ""),
                        quote=_safe_str_or_none(old_row.get("quote")),
                    ),
                    new=ChangeValue(value=claim.quote, quote=claim.quote),
                    resolution=None,
                )
            )
            continue

        if prev_claim_list:
            old_row = prev_claim_list[0]
            old_label = str(old_row.get("label", "unclear"))
            old_quote = str(old_row.get("quote") or "")
            old_text = str(old_row.get("text") or "")

            if old_label == "unclear":
                if normalize_topic_value(topic, old_quote, old_text) != normalize_topic_value(
                    topic, claim.quote, claim.text
                ):
                    seen_keys.add(dedup_key)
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

            old_norm = normalize_topic_value(topic, old_quote, old_text)
            new_norm = normalize_topic_value(topic, claim.quote, claim.text)
            if old_norm != new_norm:
                seen_keys.add(dedup_key)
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
            seen_keys.add(dedup_key)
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

        seen_keys.add(dedup_key)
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
