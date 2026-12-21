"""Canonical topic taxonomy, required topics by request type, and display metadata."""

from app.models import ImportanceType, RequestType, TopicType

ALL_TOPICS: tuple[TopicType, ...] = (
    "deliverable",
    "goal",
    "audience",
    "pages",
    "features",
    "content",
    "style",
    "deadline",
    "budget",
    "platform",
    "hosting",
    "maintenance",
    "payments",
    "accounts",
    "integrations",
    "definition_of_done",
    "exclusions",
)

REQUIRED_TOPICS_BY_TYPE: dict[RequestType, tuple[TopicType, ...]] = {
    "website": (
        "deliverable",
        "goal",
        "pages",
        "features",
        "content",
        "style",
        "deadline",
        "budget",
        "hosting",
        "definition_of_done",
    ),
    "app": (
        "deliverable",
        "goal",
        "platform",
        "features",
        "accounts",
        "payments",
        "style",
        "deadline",
        "budget",
        "definition_of_done",
    ),
    "design": (
        "deliverable",
        "goal",
        "audience",
        "style",
        "content",
        "features",
        "deadline",
        "budget",
        "definition_of_done",
    ),
    "other": (
        "deliverable",
        "goal",
        "audience",
        "features",
        "style",
        "deadline",
        "budget",
        "definition_of_done",
    ),
}

TOPIC_DISPLAY_NAMES: dict[TopicType, str] = {
    "deliverable": "Deliverable",
    "goal": "Goal",
    "audience": "Audience",
    "pages": "Pages",
    "features": "Features",
    "content": "Content",
    "style": "Style",
    "deadline": "Deadline",
    "budget": "Budget",
    "platform": "Platform",
    "hosting": "Hosting",
    "maintenance": "Maintenance",
    "payments": "Payments",
    "accounts": "Accounts",
    "integrations": "Integrations",
    "definition_of_done": "Definition of Done",
    "exclusions": "Exclusions",
}

HIGH_IMPORTANCE_TOPICS: frozenset[TopicType] = frozenset(
    {"deliverable", "goal", "pages", "deadline", "budget", "platform"}
)
MEDIUM_IMPORTANCE_TOPICS: frozenset[TopicType] = frozenset(
    {"features", "content", "style", "audience", "payments", "accounts"}
)

CHECKLIST_TOPICS: frozenset[TopicType] = frozenset({"deliverable", "features"})


def get_topic_importance(topic: TopicType) -> ImportanceType:
    """Return missing-decision importance tier for a topic."""
    if topic in HIGH_IMPORTANCE_TOPICS:
        return "high"
    if topic in MEDIUM_IMPORTANCE_TOPICS:
        return "medium"
    return "low"
