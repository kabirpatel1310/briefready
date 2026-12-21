"""Deterministic parser for structured 'Clarification - <topic>: <answer>' lines."""

import re
from typing import Iterable

from app.contradictions import normalize_topic_value
from app.models import Change, ChangeValue, Claim, ClaimLabelType, TopicType, VagueTerm
from app.rules import (
    get_vague_term_topic,
    has_hedge,
    has_negation,
    is_non_rejecting_budget_phrase,
    scan_vague_terms,
)
from app.topics import ALL_TOPICS

_ALL_TOPICS_SET = frozenset(ALL_TOPICS)

CLARIFICATION_LINE_RE = re.compile(
    r"^Clarification\s*[-–—]\s*(\w+):\s*(.+?)\s*$",
    re.MULTILINE | re.IGNORECASE,
)

# Strip any line starting with Clarification - <topic>: before sending to the LLM.
ANY_CLARIFICATION_LINE_RE = re.compile(
    r"^Clarification\s*[-–—]\s*\w+:.*$",
    re.MULTILINE | re.IGNORECASE,
)

CLARIFICATION_SKIP_VALUES: frozenset[str] = frozenset(
    {
        "not sure",
        "not decided",
        "decide later",
        "no payments",
        "n/a",
        "none",
        "unknown",
        "tbd",
        "skip",
    }
)


def strip_clarification_lines_with_map(clean_text: str) -> tuple[str, list[int]]:
    """Remove all Clarification lines without sending them to the LLM.

    Returns (base_text, orig_indices) where orig_indices[i] maps base_text[i]
    to its exact character index in clean_text.
    """
    skip_mask = [False] * len(clean_text)
    for match in ANY_CLARIFICATION_LINE_RE.finditer(clean_text):
        for idx in range(match.start(), match.end()):
            skip_mask[idx] = True

    base_chars: list[str] = []
    orig_indices: list[int] = []
    for idx, ch in enumerate(clean_text):
        if not skip_mask[idx]:
            base_chars.append(ch)
            orig_indices.append(idx)

    return "".join(base_chars), orig_indices


def remap_claims_to_clean_text(
    claims: Iterable[Claim],
    clean_text: str,
    orig_indices: list[int],
) -> list[Claim]:
    """Remap Claim character offsets from base_text back to clean_text."""
    remapped: list[Claim] = []
    for claim in claims:
        if 0 <= claim.start < claim.end <= len(orig_indices):
            new_start = orig_indices[claim.start]
            new_end = orig_indices[claim.end - 1] + 1
            remapped.append(
                claim.model_copy(
                    update={
                        "start": new_start,
                        "end": new_end,
                        "quote": clean_text[new_start:new_end],
                    }
                )
            )
    return remapped


def _classify_clarification_answer(topic: TopicType, answer: str) -> tuple[ClaimLabelType, float]:
    """Classify answer deterministically using existing negation, hedge, and vague-term rules."""
    if has_negation(answer) and not (topic == "budget" and is_non_rejecting_budget_phrase(answer)):
        return "excluded", 0.8
    if has_hedge(answer) or bool(scan_vague_terms(answer)):
        return "unclear", 0.8
    return "confirmed", 1.0


def parse_clarification_claims(clean_text: str) -> tuple[list[Claim], list[Claim]]:
    """Parse valid Clarification lines deterministically into claims and excluded items.

    If the same topic appears twice, the last line wins.
    """
    latest_by_topic: dict[TopicType, Claim] = {}

    for match in CLARIFICATION_LINE_RE.finditer(clean_text):
        raw_topic = match.group(1).strip().lower()
        if raw_topic not in _ALL_TOPICS_SET:
            continue
        topic: TopicType = raw_topic  # type: ignore[assignment]

        answer = match.group(2).strip()
        if not answer or answer.lower() in CLARIFICATION_SKIP_VALUES:
            continue

        ans_start = match.start(2)
        ans_end = match.end(2)
        # Ensure exact match with trimmed answer if regex trailing whitespace overlapped
        while ans_start < ans_end and clean_text[ans_start].isspace():
            ans_start += 1
        while ans_end > ans_start and clean_text[ans_end - 1].isspace():
            ans_end -= 1
        if ans_start >= ans_end:
            continue
        exact_answer = clean_text[ans_start:ans_end]

        label, confidence = _classify_clarification_answer(topic, exact_answer)
        latest_by_topic[topic] = Claim(
            id="clar-tmp",
            topic=topic,
            label=label,
            text=exact_answer,
            quote=exact_answer,
            start=ans_start,
            end=ans_end,
            reason="Answered in clarification",
            confidence=confidence,
        )

    clar_claims: list[Claim] = []
    clar_excluded: list[Claim] = []
    for item in latest_by_topic.values():
        if item.label == "excluded":
            clar_excluded.append(item)
        else:
            clar_claims.append(item)
    return clar_claims, clar_excluded


def merge_clarifications(
    base_claims: list[Claim],
    base_excluded: list[Claim],
    clar_claims: list[Claim],
    clar_excluded: list[Claim],
    vague_terms: list[VagueTerm],
) -> tuple[list[Claim], list[Claim], list[VagueTerm], list[Change]]:
    """Replace overlapping base claims by topic, flag contradictions, and drop resolved vague chips."""
    if not clar_claims and not clar_excluded:
        return base_claims, base_excluded, vague_terms, []

    base_confirmed_by_topic: dict[TopicType, Claim] = {
        c.topic: c for c in base_claims if c.label == "confirmed"
    }
    base_excluded_by_topic: dict[TopicType, Claim] = {e.topic: e for e in base_excluded}

    contradictions: list[Change] = []
    for item in clar_claims + clar_excluded:
        old_conf = base_confirmed_by_topic.get(item.topic)
        old_excl = base_excluded_by_topic.get(item.topic)

        if old_conf is not None:
            if item.label == "excluded":
                contradictions.append(
                    Change(
                        topic=item.topic,
                        type="contradiction",
                        old=ChangeValue(value=old_conf.text or old_conf.quote, quote=old_conf.quote),
                        new=ChangeValue(value=item.quote, quote=item.quote),
                        resolution=None,
                    )
                )
            elif item.label == "confirmed":
                old_val = normalize_topic_value(item.topic, old_conf.quote, old_conf.text)
                new_val = normalize_topic_value(item.topic, item.quote, item.text)
                if old_val != new_val:
                    contradictions.append(
                        Change(
                            topic=item.topic,
                            type="contradiction",
                            old=ChangeValue(value=old_conf.text or old_conf.quote, quote=old_conf.quote),
                            new=ChangeValue(value=item.quote, quote=item.quote),
                            resolution=None,
                        )
                    )
        elif old_excl is not None and item.label == "confirmed":
            contradictions.append(
                Change(
                    topic=item.topic,
                    type="contradiction",
                    old=ChangeValue(value=old_excl.text or old_excl.quote, quote=old_excl.quote),
                    new=ChangeValue(value=item.quote, quote=item.quote),
                    resolution=None,
                )
            )

    clar_topics = {c.topic for c in clar_claims} | {e.topic for e in clar_excluded}
    merged_claims = [c for c in base_claims if c.topic not in clar_topics] + clar_claims
    merged_excluded = [e for e in base_excluded if e.topic not in clar_topics] + clar_excluded

    merged_claims.sort(key=lambda item: (item.start, item.end))
    merged_excluded.sort(key=lambda item: (item.start, item.end))

    final_claims = [c.model_copy(update={"id": f"c{idx}"}) for idx, c in enumerate(merged_claims, start=1)]
    final_excluded = [e.model_copy(update={"id": f"e{idx}"}) for idx, e in enumerate(merged_excluded, start=1)]

    confirmed_clar_topics = {c.topic for c in clar_claims if c.label == "confirmed"}
    filtered_vague = [
        v for v in vague_terms if get_vague_term_topic(v.term) not in confirmed_clar_topics
    ]

    return final_claims, final_excluded, filtered_vague, contradictions
