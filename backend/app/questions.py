"""Dependency-ranked client question builder."""

from app.models import Claim, MissingItem, Question, TopicType
from app.priority import get_blocked_topics, score_topic_priority
from app.rules import QUESTION_TEMPLATES, VAGUE_TERMS


def _question_text_for_topic(topic: TopicType, unclear_claims: list[Claim]) -> str:
    """Use vague-term ask if an unclear claim directly matches one, else template."""
    for claim in unclear_claims:
        q_lower = claim.quote.strip().lower()
        if q_lower in VAGUE_TERMS:
            return VAGUE_TERMS[q_lower]
    template = QUESTION_TEMPLATES.get(topic)
    if template:
        return template["text"]
    return f"Could you clarify your requirements for {topic.replace('_', ' ')}?"


def build_questions(
    claims: list[Claim],
    missing: list[MissingItem],
    *,
    limit: int = 10,
) -> list[Question]:
    """Generate top-N client questions sorted by dependency impact score."""
    open_topics: list[TopicType] = []
    seen: set[TopicType] = set()

    unclear_by_topic: dict[TopicType, list[Claim]] = {}
    for claim in claims:
        if claim.label == "unclear":
            unclear_by_topic.setdefault(claim.topic, []).append(claim)
            if claim.topic not in seen:
                seen.add(claim.topic)
                open_topics.append(claim.topic)

    for item in missing:
        if item.topic not in seen:
            seen.add(item.topic)
            open_topics.append(item.topic)

    ranked = sorted(
        open_topics,
        key=lambda t: (-score_topic_priority(t), t),
    )[:limit]

    questions: list[Question] = []
    for idx, topic in enumerate(ranked, start=1):
        template = QUESTION_TEMPLATES.get(topic, {})
        blocked = get_blocked_topics(topic)
        questions.append(
            Question(
                id=f"q{idx}",
                topic=topic,
                text=_question_text_for_topic(topic, unclear_by_topic.get(topic, [])),
                priority=idx,
                why=template.get("why", "Clarifying this avoids rework."),
                blocks=blocked,
                scope_impact=template.get("scope_impact", ""),
            )
        )
    return questions
