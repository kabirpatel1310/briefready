"""Request type detection, missing topic scan, and completeness scoring."""

import re

from app.models import Claim, Completeness, MissingItem, RequestType, TopicType
from app.topics import REQUIRED_TOPICS_BY_TYPE, get_topic_importance

_WEBSITE_KW = re.compile(
    r"\b(?:website|web\s*site|landing\s+page|site|pages?|3-page|blog|homepage|directory)\b",
    re.IGNORECASE,
)
_APP_KW = re.compile(
    r"\b(?:web\s*app|mobile\s+app|android\s+app|ios\s+app|app|dashboard|portal|tracking)\b",
    re.IGNORECASE,
)
_DESIGN_KW = re.compile(
    r"\b(?:logo|branding|brand\s+identity|wireframe|mockup|prototype|ui\s+design|illustration|redesign\s+our\s+logo)\b",
    re.IGNORECASE,
)


def detect_request_type(text: str, claims: list[Claim]) -> RequestType:
    """Detect whether request is website, app, design, or other using keyword scores."""
    scores: dict[RequestType, int] = {"website": 0, "app": 0, "design": 0, "other": 0}

    scores["website"] += len(_WEBSITE_KW.findall(text)) * 2
    scores["app"] += len(_APP_KW.findall(text)) * 2
    scores["design"] += len(_DESIGN_KW.findall(text)) * 2

    # Boost from extracted deliverable claim quote if present
    for claim in claims:
        if claim.topic == "deliverable":
            q = claim.quote.lower()
            if "app" in q or "dashboard" in q:
                scores["app"] += 3
            elif "logo" in q or "design" in q or "mockup" in q or "wireframe" in q:
                scores["design"] += 3
            elif "website" in q or "site" in q or "landing page" in q or "directory" in q:
                scores["website"] += 3

    best_type: RequestType = "other"
    best_score = 0
    for req_type in ("website", "app", "design"):
        if scores[req_type] > best_score:
            best_score = scores[req_type]
            best_type = req_type
    return best_type


def find_missing_topics(
    request_type: RequestType,
    claims: list[Claim],
    excluded: list[Claim],
) -> list[MissingItem]:
    """Return required topics that have no confirmed, unclear, or excluded claim."""
    covered: set[TopicType] = {c.topic for c in claims} | {e.topic for e in excluded}
    missing: list[MissingItem] = []
    for topic in REQUIRED_TOPICS_BY_TYPE[request_type]:
        if topic not in covered:
            missing.append(
                MissingItem(
                    topic=topic,
                    importance=get_topic_importance(topic),
                    reason="Not stated in client request",
                )
            )
    return missing


def compute_completeness(request_type: RequestType, claims: list[Claim]) -> Completeness:
    """Compute stated (confirmed) required topics out of total required topics."""
    required = REQUIRED_TOPICS_BY_TYPE[request_type]
    confirmed_topics = {
        c.topic for c in claims if c.label == "confirmed" and c.topic in required
    }
    return Completeness(stated=len(confirmed_topics), total=len(required))
