"""Dependency-ranked client question builder."""

from typing import Optional

from app.deps.graph import DependencyGraph
from app.deps.impact import build_critical_path
from app.models import Claim, MissingItem, Question, TopicType
from app.priority import get_blocked_topics, score_topic_priority
from app.rules import QUESTION_TEMPLATES, VAGUE_TERMS

_MULTI_ITEM_QUESTION_TOPICS: frozenset[TopicType] = frozenset({"features", "integrations"})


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
    graph: Optional[DependencyGraph] = None,
) -> list[Question]:
    """Generate top-N client questions sorted by dependency impact score.

    Skips scalar topics that are already confirmed so detailed client requests
    do not produce redundant questions.
    """
    confirmed_scalar_topics: set[TopicType] = {
        c.topic
        for c in claims
        if c.label == "confirmed" and c.topic not in _MULTI_ITEM_QUESTION_TOPICS
    }

    open_topics: list[TopicType] = []
    seen: set[TopicType] = set()

    unclear_by_topic: dict[TopicType, list[Claim]] = {}
    for claim in claims:
        if claim.label == "unclear":
            if claim.topic in confirmed_scalar_topics:
                continue
            unclear_by_topic.setdefault(claim.topic, []).append(claim)
            if claim.topic not in seen:
                seen.add(claim.topic)
                open_topics.append(claim.topic)

    for item in missing:
        if item.topic in confirmed_scalar_topics:
            continue
        if item.topic not in seen:
            seen.add(item.topic)
            open_topics.append(item.topic)

    meta_by_topic: dict[TopicType, tuple[int, list[str], dict[str, str], str]] = {}
    if graph is not None and open_topics:
        _cp, meta_by_topic = build_critical_path(graph, open_topics)

    def _sort_key(topic: TopicType) -> tuple[int, str]:
        if topic in meta_by_topic:
            return (-meta_by_topic[topic][0], topic)
        return (-score_topic_priority(topic), topic)

    ranked = sorted(open_topics, key=_sort_key)[:limit]

    questions: list[Question] = []
    for idx, topic in enumerate(ranked, start=1):
        template = QUESTION_TEMPLATES.get(topic, {})
        if topic in meta_by_topic:
            _score, blocked, impact_dict, explanation = meta_by_topic[topic]
        else:
            blocked = get_blocked_topics(topic)
            impact_dict = {"cost": "medium", "timeline": "medium", "complexity": "low"}
            explanation = template.get("why", "Clarifying this avoids rework.")

        questions.append(
            Question(
                id=f"q{idx}",
                topic=topic,
                text=_question_text_for_topic(topic, unclear_by_topic.get(topic, [])),
                priority=idx,
                why=template.get("why", "Clarifying this avoids rework."),
                blocks=blocked,
                scope_impact=template.get("scope_impact", ""),
                impact=impact_dict,
                explanation=explanation,
            )
        )
    return questions
