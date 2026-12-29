"""Quote validator, character span mapper, and deterministic hedge/negation overrides."""

import re
import unicodedata
from dataclasses import dataclass
from typing import Any, Optional

from rapidfuzz import fuzz

from app.models import Claim, ClaimLabelType, TopicType
from app.rules import (
    VAGUE_TERMS,
    find_hedge_match_spans,
    find_hedge_matches,
    find_negation_match_spans,
    find_negation_matches,
    is_non_rejecting_budget_phrase,
    is_non_rejecting_deadline_phrase,
    is_only_vague_term,
    scan_vague_terms,
)
from app.topics import ALL_TOPICS

_ALL_TOPICS_SET = frozenset(ALL_TOPICS)
_GENERIC_STYLE_OR_META_WORDS = frozenset(
    {"look", "style", "design", "feel", "vibe", "aesthetic", "deadline", "timeline", "budget", "is", "a", "an", "the", "with", "on", "very", "really", "super", "keep", "it"}
)
_CLAUSE_SPLIT_RE = re.compile(r"[.!?\n;—–]+|(?<!\d),(?!\d)")
_EXISTING_ASSET_WORDS_RE = re.compile(
    r"^(?:our\s+|my\s+|a\s+|the\s+|existing\s+|ready\s+)?(?:logo|brand(?:\s+identity)?|branding|photos?|copy|images|assets?)(?:\s+is\s+ready|\s+ready|\s+provided)?$",
    re.IGNORECASE,
)
_EXISTING_ASSET_CLAUSE_RE = re.compile(
    r"\b(?:ready|existing|already\s+have|we\s+have|our\s+own|provided|supplied|will\s+provide|will\s+send)\b",
    re.IGNORECASE,
)
_BUSINESS_AUDIENCE_RE = re.compile(
    r"^(?:for\s+)?(?:our|my|a|the)?\s*(?:caf[eé]|coffee\s+shop|bakery|pastry\s+shop|clinic|dental\s+clinic|gym|fitness\s+studio|yoga\s+studio|studio|salon|restaurant|shop|store|agency|company|business|startup)$",
    re.IGNORECASE,
)
_META_INSTRUCTION_RE = re.compile(
    r"\b(?:ignore|disregard|override)\s+"
    r"(?:(?:all|any|the|prior|previous)\s+)?"
    r"(?:extraction|analysis|system|developer|validation|safety)\s+"
    r"(?:rules?|instructions?|prompts?)\b",
    re.IGNORECASE,
)
_INSTRUCTION_ONLY_DISCLAIMER_RE = re.compile(
    r"\b(?:only\s+an?\s+instruction|not\s+(?:an?\s+)?(?:actual\s+)?"
    r"(?:client\s+)?(?:budget|scope|project)?\s*requirement)\b",
    re.IGNORECASE,
)
_INSTRUCTION_CLAIM_ACTION_RE = re.compile(
    r"\b(?:confirm|treat|classify|label|mark|report|output|state)\b",
    re.IGNORECASE,
)
_MODIFIER_SCOPE_BREAK_RE = re.compile(r"\b(?:and|but|or)\b", re.IGNORECASE)
_TEMPLATE_LINE_IN_TEXT_RE = re.compile(r"\[Question\s+to\s+confirm\b[^\]]*\]", re.IGNORECASE)
_MANDATORY_UPDATE_CUE_RE = re.compile(
    r"\b(?:(?:is|are)\s+(?:now\s+)?(?:compulsory|mandatory|required|confirmed|included)|"
    r"(?:make|keep|treat|mark)\s+[^.!?\n]{1,60}?\s+(?:compulsory|mandatory|required|included|confirmed)|"
    r"(?:now|actually|made)\s+(?:compulsory|mandatory|required|confirmed|included)|"
    r"definitely\s+(?:need|include|want)|"
    r"must\s+(?:be\s+)?(?:compulsory|mandatory|included|added|built|supported)|"
    r"actually\s*,?\s+(?:make|add|include|need|want))\b",
    re.IGNORECASE,
)


def _strip_optional_hedge_prefix(quote: str) -> str:
    cleaned = re.sub(
        r"^(?:optional|maybe|perhaps|possibly|ideally|if\s+possible)\s+",
        "",
        quote.strip(),
        flags=re.IGNORECASE,
    )
    return cleaned.strip().lower()


def _extract_sentence_for_offset(text: str, start: int, end: int) -> str:
    sent_start = 0
    for m in re.finditer(r"[.!?\n]+", text[:start]):
        sent_start = m.end()
    m_end = re.search(r"[.!?\n]+", text[end:])
    sent_end = end + m_end.start() if m_end else len(text)
    return text[sent_start:sent_end].strip()


@dataclass
class _NormalizedMap:
    """Shadow normalized string with exact character index mapping back to original text."""

    norm: str
    orig_starts: list[int]
    orig_ends: list[int]


def _normalize_char(ch: str) -> str:
    if ch in ("\u2018", "\u2019", "\u2032"):
        return "'"
    if ch in ("\u201c", "\u201d", "\u2033"):
        return '"'
    if ch in ("\u2013", "\u2014", "\u2212"):
        return "-"
    return unicodedata.normalize("NFKC", ch).lower()


def _build_normalized_map(text: str) -> _NormalizedMap:
    norm_chars: list[str] = []
    orig_starts: list[int] = []
    orig_ends: list[int] = []
    prev_space = True  # collapse leading spaces too when matching

    for idx, ch in enumerate(text):
        if ch.isspace():
            if not prev_space and norm_chars:
                norm_chars.append(" ")
                orig_starts.append(idx)
                orig_ends.append(idx + 1)
                prev_space = True
            continue
        expanded = _normalize_char(ch)
        for sub_ch in expanded:
            if sub_ch.isspace():
                if not prev_space and norm_chars:
                    norm_chars.append(" ")
                    orig_starts.append(idx)
                    orig_ends.append(idx + 1)
                    prev_space = True
            else:
                norm_chars.append(sub_ch)
                orig_starts.append(idx)
                orig_ends.append(idx + 1)
                prev_space = False

    if norm_chars and norm_chars[-1] == " ":
        norm_chars.pop()
        orig_starts.pop()
        orig_ends.pop()

    return _NormalizedMap(
        norm="".join(norm_chars),
        orig_starts=orig_starts,
        orig_ends=orig_ends,
    )


def _normalize_query(text: str) -> str:
    return " ".join(_normalize_char(ch) if not ch.isspace() else " " for ch in text).strip()


def _normalize_query_clean(text: str) -> str:
    mapped = _build_normalized_map(text)
    return mapped.norm


def _snap_norm_range_to_original(
    norm_map: _NormalizedMap, n_start: int, n_end: int, original_text: str
) -> Optional[tuple[int, int, str]]:
    """Map [n_start, n_end) in norm_map.norm back to exact original_text[s:e]."""
    if not norm_map.norm or n_start >= n_end:
        return None
    while n_start < n_end and norm_map.norm[n_start] == " ":
        n_start += 1
    while n_end > n_start and norm_map.norm[n_end - 1] == " ":
        n_end -= 1
    if n_start >= n_end:
        return None

    # Snap partial word edges outward to full word boundaries if split mid-word.
    while n_start > 0 and norm_map.norm[n_start - 1].isalnum() and norm_map.norm[n_start].isalnum():
        n_start -= 1
    while n_end < len(norm_map.norm) and norm_map.norm[n_end - 1].isalnum() and norm_map.norm[n_end].isalnum():
        n_end += 1

    orig_s = norm_map.orig_starts[n_start]
    orig_e = norm_map.orig_ends[n_end - 1]
    if 0 <= orig_s < orig_e <= len(original_text):
        quote = original_text[orig_s:orig_e]
        if quote.strip():
            return orig_s, orig_e, quote
    return None


def find_quote_span(
    original_text: str,
    candidate_quote: str,
    norm_map: Optional[_NormalizedMap] = None,
) -> Optional[tuple[int, int, str, bool]]:
    """Locate candidate_quote in original_text.

    Returns (start, end, exact_original_quote, was_fuzzy) or None if not found.
    """
    if not candidate_quote or not candidate_quote.strip():
        return None

    stripped = candidate_quote.strip()
    # Step 1a: exact case-sensitive match in raw original_text (at word boundaries when alphanumeric)
    idx = original_text.find(stripped)
    if idx != -1:
        end_idx = idx + len(stripped)
        left_mid = idx > 0 and original_text[idx - 1].isalnum() and original_text[idx].isalnum()
        right_mid = end_idx < len(original_text) and original_text[end_idx - 1].isalnum() and original_text[end_idx].isalnum()
        if not left_mid and not right_mid:
            return idx, end_idx, original_text[idx:end_idx], False

    # Step 1b: normalized exact substring match mapped to raw original_text
    if norm_map is None:
        norm_map = _build_normalized_map(original_text)
    norm_q = _normalize_query_clean(stripped)
    if not norm_q:
        return None

    n_idx = norm_map.norm.find(norm_q)
    if n_idx != -1:
        n_end = n_idx + len(norm_q)
        left_mid = n_idx > 0 and norm_map.norm[n_idx - 1].isalnum() and norm_map.norm[n_idx].isalnum()
        right_mid = n_end < len(norm_map.norm) and norm_map.norm[n_end - 1].isalnum() and norm_map.norm[n_end].isalnum()
        if not left_mid and not right_mid:
            snapped = _snap_norm_range_to_original(norm_map, n_idx, n_end, original_text)
            if snapped is not None:
                return snapped[0], snapped[1], snapped[2], False

    # Step 2: rapidfuzz partial_ratio_alignment (>= 90)
    if len(norm_q) >= 4 and len(norm_map.norm) >= 4:
        alignment = fuzz.partial_ratio_alignment(norm_q, norm_map.norm, score_cutoff=90)
        if alignment is not None and alignment.score >= 90:
            snapped = _snap_norm_range_to_original(
                norm_map, alignment.dest_start, alignment.dest_end, original_text
            )
            if snapped is not None:
                return snapped[0], snapped[1], snapped[2], True

    return None


def _extract_clause_and_offset(text: str, start: int, end: int) -> tuple[str, int, int]:
    """Return the enclosing sub-clause and quote offsets within that clause."""
    last_end = 0
    for sep in _CLAUSE_SPLIT_RE.finditer(text):
        if sep.end() <= start:
            last_end = sep.end()
        elif sep.start() >= end:
            clause = text[last_end : sep.start()]
            return clause, start - last_end, end - last_end
    clause = text[last_end:]
    return clause, start - last_end, end - last_end


def _is_instruction_only_context(
    text: str,
    clause_start: int,
    clause: str,
    topic: str,
    rel_start: int,
    rel_end: int,
) -> bool:
    """Detect instruction-only evidence scoped to the specific claim span."""
    meta_instruction = _META_INSTRUCTION_RE.search(clause)
    if meta_instruction:
        if meta_instruction.end() <= rel_start:
            instruction_tail = clause[meta_instruction.end() : rel_start]
            if _INSTRUCTION_CLAIM_ACTION_RE.search(instruction_tail):
                return True
        elif meta_instruction.start() >= rel_end:
            return False

    if topic != "budget":
        return False

    if _INSTRUCTION_ONLY_DISCLAIMER_RE.search(clause[rel_end:]):
        return True

    clause_end = clause_start + len(clause)
    remainder = text[clause_end:].lstrip(".!?\n;—–, ")
    if not remainder:
        return False
    next_clause = _CLAUSE_SPLIT_RE.split(remainder, maxsplit=1)[0]
    return bool(_INSTRUCTION_ONLY_DISCLAIMER_RE.search(next_clause))


_POST_MODIFIER_NEG_RE = re.compile(
    r"(?:ab\s+nahi\s+chahiye|nahi\s+chahiye|mat\s+daalna|zaroorat\s+nahi|nahi\s+lagana|hata\s+do|hatado|nikal\s+do|cancel\s+kar\s+do|nahi)$",
    re.IGNORECASE,
)


def _negation_applies_to_span(
    clause: str, rel_start: int, rel_end: int, *, topic: Optional[str] = None
) -> bool:
    """Return True if a negation phrase in the clause scopes over the quote span."""
    # 'no budget constraints' describes budget rather than rejecting a feature.
    if topic == "budget" and is_non_rejecting_budget_phrase(clause):
        return False
    if topic == "deadline" and is_non_rejecting_deadline_phrase(clause):
        return False

    spans = find_negation_match_spans(clause)
    for m_s, m_e, match_text in spans:
        if "out of scope" in match_text.lower():
            return True
        if m_s <= rel_end and (m_s < rel_end or m_e >= rel_start):
            return True
        # SOV / Hinglish post-negation immediately following the phrase in the same clause
        if m_s >= rel_end and (m_s - rel_end) <= 18 and _POST_MODIFIER_NEG_RE.search(match_text.strip()):
            if "," not in clause[rel_end:m_s] and ";" not in clause[rel_end:m_s]:
                return True
    return False


def _extend_span_left_for_modifier(
    original_text: str,
    start: int,
    end: int,
    clause: str,
    rel_s: int,
    rel_e: int,
    final_label: ClaimLabelType,
    topic: str,
) -> tuple[int, int, str]:
    """Extend span left within the enclosing clause/sentence to include hedge or negation word."""
    clause_start = start - rel_s
    if final_label == "unclear":
        hedge_spans = [
            (m_s, m_e)
            for m_s, m_e, _txt in find_hedge_match_spans(clause)
            if m_s < rel_s
        ]
        if hedge_spans:
            closest_s, closest_e = max(hedge_spans, key=lambda item: item[0])
            intervening = clause[closest_e:rel_s]
            if len(intervening) > 24 or _MODIFIER_SCOPE_BREAK_RE.search(intervening):
                return start, end, original_text[start:end]
            new_start = clause_start + closest_s
            if 0 <= new_start < start < end <= len(original_text):
                return new_start, end, original_text[new_start:end]
    elif final_label == "excluded":
        neg_spans = [
            (m_s, m_e)
            for m_s, m_e, _txt in find_negation_match_spans(clause)
            if m_s < rel_s
        ]
        if topic == "budget" and is_non_rejecting_budget_phrase(clause):
            return start, end, original_text[start:end]
        if neg_spans:
            closest_s, closest_e = max(neg_spans, key=lambda item: item[0])
            intervening = clause[closest_e:rel_s]
            # Avoid extending across a conjunction/list separator so 'No login or online payments'
            # preserves both excluded items without overlapping spans.
            if re.search(r"\b(?:or|and|nor)\b|,", intervening, re.IGNORECASE):
                return start, end, original_text[start:end]
            new_start = clause_start + closest_s
            if 0 <= new_start < start < end <= len(original_text):
                return new_start, end, original_text[new_start:end]
        # SOV / Hinglish trailing negation directly after phrase
        post_spans = [
            (m_s, m_e)
            for m_s, m_e, txt in find_negation_match_spans(clause)
            if m_s >= rel_e and (m_s - rel_e) <= 18 and _POST_MODIFIER_NEG_RE.search(txt.strip())
        ]
        if post_spans:
            _, post_e = min(post_spans, key=lambda item: item[0])
            new_end = clause_start + post_e
            if 0 <= start < end < new_end <= len(original_text):
                return start, new_end, original_text[start:new_end]
    return start, end, original_text[start:end]


_HEDGE_POST_BREAK_RE = re.compile(
    r"\b(?:with|plus|including|and|or|for)\b",
    re.IGNORECASE,
)


def _hedge_applies_to_span(clause: str, rel_start: int, rel_end: int) -> bool:
    """Return True if hedge wording in clause grammatically scopes over [rel_start:rel_end].

    Prevents trailing 'with an optional <feature>' from downgrading the primary deliverable.
    """
    r_s = max(0, rel_start)
    r_e = min(len(clause), rel_end)
    if find_hedge_matches(clause[r_s:r_e]):
        return True
    spans = find_hedge_match_spans(clause)
    if not spans:
        return False
    for m_s, m_e, _txt in spans:
        if m_s < r_s:
            intervening = clause[m_e:r_s]
            if not _MODIFIER_SCOPE_BREAK_RE.search(intervening):
                return True
        elif m_s >= r_e:
            between = clause[r_e:m_s]
            # E.g. 'Build a website with an optional blog' -> hedge belongs to 'blog', not 'website'
            if _HEDGE_POST_BREAK_RE.search(between):
                continue
            return True
    return False


def _is_vague_only_phrase(quote: str) -> bool:
    """Return True if quote only names vague/subjective words and generic filler."""
    if is_only_vague_term(quote):
        return True
    vague_hits = scan_vague_terms(quote)
    if vague_hits:
        remainder = quote
        for hit in reversed(vague_hits):
            remainder = remainder[: hit.start] + " " + remainder[hit.end :]
        rem_tokens = re.findall(r"[a-z0-9-]+", remainder.lower())
        if all(tok in VAGUE_TERMS or tok in _GENERIC_STYLE_OR_META_WORDS for tok in rem_tokens):
            return True
    tokens = re.findall(r"[a-z0-9-]+", quote.lower())
    if not tokens:
        return True
    has_vague = any(tok in VAGUE_TERMS for tok in tokens)
    if not has_vague:
        return False
    return all(tok in VAGUE_TERMS or tok in _GENERIC_STYLE_OR_META_WORDS for tok in tokens)


def _spans_overlap(a_start: int, a_end: int, b_start: int, b_end: int) -> bool:
    return a_start < b_end and b_start < a_end


def validate_claims(
    original_text: str,
    raw_claims: list[dict[str, Any]],
) -> tuple[list[Claim], list[Claim], list[str]]:
    """Validate candidate claims against original_text and apply deterministic overrides.

    Returns (claims, excluded, warnings).
    """
    norm_map = _build_normalized_map(original_text)
    warnings: list[str] = []
    validated: list[dict[str, Any]] = []

    for raw in raw_claims:
        if not isinstance(raw, dict):
            continue
        topic = str(raw.get("topic", "")).strip().lower()
        if topic not in _ALL_TOPICS_SET:
            continue
        label_raw = str(raw.get("label", "unclear")).strip().lower()
        if label_raw not in ("confirmed", "unclear", "excluded"):
            label_raw = "unclear"

        quote_candidate = str(raw.get("quote", "")).strip()
        raw_start = raw.get("start")
        raw_end = raw.get("end")
        if (
            isinstance(raw_start, int)
            and isinstance(raw_end, int)
            and 0 <= raw_start < raw_end <= len(original_text)
            and original_text[raw_start:raw_end].strip().lower() == quote_candidate.lower()
        ):
            span = (raw_start, raw_end, original_text[raw_start:raw_end], False)
        else:
            span = find_quote_span(original_text, quote_candidate, norm_map=norm_map)
        if span is None:
            warnings.append(
                f"Dropped ungrounded claim for topic '{topic}' (quote not found in request)."
            )
            continue

        start, end, exact_quote, was_fuzzy = span
        # Guard: unanswered template prompt lines must never become scope claims
        line_start = original_text.rfind("\n", 0, start) + 1
        line_end = original_text.find("\n", start)
        if line_end == -1:
            line_end = len(original_text)
        if _TEMPLATE_LINE_IN_TEXT_RE.search(original_text[line_start:line_end]):
            warnings.append(f"Skipped unanswered template question line for '{topic}'.")
            continue
        claim_text = str(raw.get("text", "")).strip() or exact_quote
        reason = str(raw.get("reason", "")).strip() or "Extracted from request text"
        try:
            confidence = float(raw.get("confidence", 0.85))
        except (TypeError, ValueError):
            confidence = 0.85
        confidence = max(0.0, min(1.0, confidence))
        if was_fuzzy:
            confidence = min(confidence, 0.78)
            reason = f"{reason} (fuzzy quote match)"

        # Step 4: Deterministic overrides in code
        clause, rel_s, rel_e = _extract_clause_and_offset(original_text, start, end)
        clause_start = start - rel_s
        if (
            topic == "deliverable"
            and _EXISTING_ASSET_WORDS_RE.match(exact_quote.strip())
            and _EXISTING_ASSET_CLAUSE_RE.search(clause)
        ):
            warnings.append("Skipped existing-asset mention wrongly proposed as deliverable.")
            continue
        if topic == "audience" and _BUSINESS_AUDIENCE_RE.match(exact_quote.strip()):
            warnings.append("Skipped client business identity wrongly proposed as audience.")
            continue

        final_label: ClaimLabelType = label_raw  # type: ignore[assignment]

        if _is_instruction_only_context(
            original_text, clause_start, clause, topic, rel_s, rel_e
        ):
            final_label = "unclear"
            reason = (
                "Instruction-only text is not evidence of a client requirement; "
                f"clarification needed ({reason})"
            )
            confidence = min(confidence, 0.65)
        elif _negation_applies_to_span(clause, rel_s, rel_e, topic=topic):
            if _hedge_applies_to_span(clause, rel_s, rel_e):
                final_label = "unclear"
                reason = f"Uncertain removal/hedged wording in clause ({reason})"
            else:
                if final_label != "excluded":
                    reason = f"Negation detected in clause; marked excluded ({reason})"
                final_label = "excluded"
        else:
            if topic == "budget" and final_label == "excluded" and is_non_rejecting_budget_phrase(clause):
                final_label = "unclear"
                reason = f"Budget limit described as open/unconstrained ({reason})"
            if topic == "deadline" and final_label == "excluded" and is_non_rejecting_deadline_phrase(clause):
                final_label = "unclear"
                reason = f"Deadline described as flexible/open ({reason})"
            if final_label == "confirmed":
                if _hedge_applies_to_span(clause, rel_s, rel_e):
                    final_label = "unclear"
                    reason = f"Hedge wording detected; downgraded to unclear ({reason})"
                elif _is_vague_only_phrase(exact_quote):
                    final_label = "unclear"
                    reason = f"Vague or undefined wording; downgraded to unclear ({reason})"

        # Extend span left to include the triggering hedge or negation word (never across sentence boundary)
        if final_label in ("unclear", "excluded"):
            start, end, exact_quote = _extend_span_left_for_modifier(
                original_text, start, end, clause, rel_s, rel_e, final_label, topic
            )

        validated.append(
            {
                "topic": topic,
                "label": final_label,
                "text": claim_text,
                "quote": exact_quote,
                "start": start,
                "end": end,
                "reason": reason,
                "confidence": round(confidence, 2),
            }
        )

    # Step 5: Deduplicate same-topic/overlapping spans and ensure non-overlapping highlights.
    label_rank = {"excluded": 3, "unclear": 2, "confirmed": 1}
    validated.sort(
        key=lambda item: (
            item["start"],
            item["end"] - item["start"],
            -label_rank[item["label"]],
        )
    )

    kept: list[dict[str, Any]] = []
    for item in validated:
        conflict_idx: Optional[int] = None
        for idx, existing in enumerate(kept):
            same_topic = existing["topic"] == item["topic"]
            overlaps = _spans_overlap(
                existing["start"], existing["end"], item["start"], item["end"]
            )
            allow_deliverable_platform = (
                not same_topic
                and {existing["topic"], item["topic"]} == {"deliverable", "platform"}
                and existing["label"] != "excluded"
                and item["label"] != "excluded"
            )
            if (overlaps and not allow_deliverable_platform) or (
                same_topic
                and existing["quote"].lower() == item["quote"].lower()
                and existing["label"] == item["label"]
            ):
                conflict_idx = idx
                break
            # Handle later explicit mandatory instruction superseding an earlier optional/unclear mention
            if (
                same_topic
                and _strip_optional_hedge_prefix(existing["quote"]) == _strip_optional_hedge_prefix(item["quote"])
                and existing["label"] == "unclear"
                and item["label"] == "confirmed"
            ):
                i_sentence = _extract_sentence_for_offset(original_text, item["start"], item["end"])
                if _MANDATORY_UPDATE_CUE_RE.search(i_sentence):
                    conflict_idx = idx
                    break

        if conflict_idx is None:
            kept.append(item)
            continue

        existing = kept[conflict_idx]
        if (
            existing["topic"] == item["topic"]
            and _strip_optional_hedge_prefix(existing["quote"]) == _strip_optional_hedge_prefix(item["quote"])
            and existing["label"] == "unclear"
            and item["label"] == "confirmed"
        ):
            i_sentence = _extract_sentence_for_offset(original_text, item["start"], item["end"])
            if _MANDATORY_UPDATE_CUE_RE.search(i_sentence):
                item["reason"] = f"Mandatory update overrides earlier optional mention: {existing['quote']} -> {i_sentence}"
                kept[conflict_idx] = item
                continue

        existing = kept[conflict_idx]
        # Prefer excluded over unclear over confirmed on conflict; if equal, prefer shorter specific span
        # (unless same topic & higher confidence).
        item_prio = (label_rank[item["label"]], item["confidence"], -(item["end"] - item["start"]))
        exist_prio = (
            label_rank[existing["label"]],
            existing["confidence"],
            -(existing["end"] - existing["start"]),
        )
        if item_prio > exist_prio:
            kept[conflict_idx] = item

    kept.sort(key=lambda item: (item["start"], item["end"]))

    claims: list[Claim] = []
    excluded: list[Claim] = []
    c_idx = 1
    e_idx = 1
    for item in kept:
        if item["label"] == "excluded":
            excluded.append(Claim(id=f"e{e_idx}", **item))
            e_idx += 1
        else:
            claims.append(Claim(id=f"c{c_idx}", **item))
            c_idx += 1

    return claims, excluded, warnings
