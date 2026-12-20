"""Dependency graph and priority scoring for client clarification questions."""

from app.models import TopicType
from app.topics import get_topic_importance

DEPENDENCY_MAP: dict[TopicType, tuple[TopicType, ...]] = {
    "deliverable": ("goal", "platform", "pages", "features", "budget"),
    "goal": ("pages", "features", "audience", "definition_of_done"),
    "platform": ("features", "hosting", "accounts", "budget"),
    "pages": ("content", "budget", "deadline"),
    "features": ("budget", "deadline", "accounts", "integrations"),
    "payments": ("accounts", "integrations", "budget"),
    "accounts": ("features", "hosting", "deadline"),
    "audience": ("content", "style"),
    "style": ("content",),
    "content": ("deadline",),
    "budget": ("features", "pages"),
    "deadline": ("features", "content"),
    "hosting": ("maintenance",),
    "integrations": ("deadline", "budget"),
    "definition_of_done": (),
    "maintenance": (),
    "exclusions": (),
}

_IMPORTANCE_WEIGHT: dict[str, int] = {"high": 3, "medium": 2, "low": 1}


def get_blocked_topics(topic: TopicType) -> list[str]:
    """Return downstream topics unblocked by resolving this topic."""
    return list(DEPENDENCY_MAP.get(topic, ()))


def score_topic_priority(topic: TopicType) -> int:
    """Compute dependency-aware priority score: importance_weight + 2 * blocked_count."""
    importance = get_topic_importance(topic)
    weight = _IMPORTANCE_WEIGHT.get(importance, 1)
    blocked = get_blocked_topics(topic)
    return weight + 2 * len(blocked)
