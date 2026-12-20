"""Deterministic project brief builder. Never imports or calls any LLM."""

from app.models import (
    Brief,
    BriefField,
    ChecklistItem,
    Claim,
    ClarificationItem,
    ExclusionItem,
    LabelType,
    RequestType,
    TopicType,
)
from app.topics import CHECKLIST_TOPICS, REQUIRED_TOPICS_BY_TYPE, TOPIC_DISPLAY_NAMES

_TITLE_BY_TYPE: dict[RequestType, str] = {
    "website": "Website project brief",
    "app": "App project brief",
    "design": "Design project brief",
    "other": "Project brief",
}


def _clean_confirmed_value(claim: Claim) -> str:
    """Format a concise deterministic value strictly from a confirmed claim."""
    quote = claim.quote.strip()
    if claim.topic == "deliverable" and len(quote) <= 30:
        return quote[:1].upper() + quote[1:]
    if claim.topic in ("pages", "budget", "deadline", "platform") and len(quote) <= 40:
        return quote[:1].upper() + quote[1:] if quote[0].isalpha() else quote
    return claim.text


def build_brief(
    request_type: RequestType,
    claims: list[Claim],
    excluded: list[Claim],
) -> Brief:
    """Build deterministic brief strictly from validated claims and exclusions."""
    confirmed_by_topic: dict[TopicType, list[Claim]] = {}
    unclear_by_topic: dict[TopicType, list[Claim]] = {}
    excluded_by_topic: dict[TopicType, list[Claim]] = {}

    for claim in claims:
        if claim.label == "confirmed":
            confirmed_by_topic.setdefault(claim.topic, []).append(claim)
        elif claim.label == "unclear":
            unclear_by_topic.setdefault(claim.topic, []).append(claim)

    for excl in excluded:
        excluded_by_topic.setdefault(excl.topic, []).append(excl)

    fields: list[BriefField] = []
    seen_topics: set[TopicType] = set()

    ordered_topics: list[TopicType] = list(REQUIRED_TOPICS_BY_TYPE[request_type])
    for topic in confirmed_by_topic:
        if topic not in ordered_topics:
            ordered_topics.append(topic)

    for topic in ordered_topics:
        if topic in seen_topics:
            continue
        seen_topics.add(topic)
        display_name = TOPIC_DISPLAY_NAMES.get(topic, topic.replace("_", " ").title())

        if topic in confirmed_by_topic:
            first_confirmed = confirmed_by_topic[topic][0]
            value = (
                "; ".join(_clean_confirmed_value(c) for c in confirmed_by_topic[topic])
                if len(confirmed_by_topic[topic]) > 1
                else _clean_confirmed_value(first_confirmed)
            )
            fields.append(
                BriefField(
                    name=display_name,
                    value=value,
                    status="confirmed",
                    quote=first_confirmed.quote,
                )
            )
        else:
            status: LabelType = "missing"
            if topic in unclear_by_topic:
                status = "unclear"
            elif topic in excluded_by_topic:
                status = "excluded"
            fields.append(
                BriefField(
                    name=display_name,
                    value="To be confirmed",
                    status=status,
                    quote=None,
                )
            )

    # Checklist: strictly confirmed deliverable and features claims only
    checklist: list[ChecklistItem] = []
    seen_checklist: set[str] = set()
    for claim in claims:
        if claim.label == "confirmed" and claim.topic in CHECKLIST_TOPICS:
            label_text = claim.quote.strip()
            if label_text and label_text[0].isalpha():
                label_text = label_text[0].upper() + label_text[1:]
            key = label_text.lower()
            if label_text and key not in seen_checklist:
                seen_checklist.add(key)
                checklist.append(ChecklistItem(item=label_text, status="confirmed"))

    exclusions: list[ExclusionItem] = [
        ExclusionItem(
            topic=excl.topic,
            text=excl.text,
            quote=excl.quote,
            status="excluded",
        )
        for excl in excluded
    ]

    needs_clarification: list[ClarificationItem] = []
    seen_clarify: set[tuple[str, str]] = set()
    for claim in claims:
        if claim.label == "unclear":
            note = f"'{claim.quote}' needs clarification ({claim.reason})"
            dedup_key = (claim.topic, claim.quote.lower())
            if dedup_key not in seen_clarify:
                seen_clarify.add(dedup_key)
                needs_clarification.append(
                    ClarificationItem(topic=claim.topic, note=note)
                )

    return Brief(
        title=_TITLE_BY_TYPE.get(request_type, "Project brief"),
        fields=fields,
        checklist=checklist,
        exclusions=exclusions,
        needs_clarification=needs_clarification,
    )
