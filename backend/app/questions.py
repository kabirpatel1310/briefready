"""Dependency-ranked, coverage-aware client question builder with semantic dedup."""

import re
from typing import Optional

from app.coverage import RequirementCoverageItem
from app.deps.graph import DependencyGraph
from app.deps.impact import build_critical_path
from app.intent import InputIntentResult
from app.models import Claim, MissingItem, Question, TopicType
from app.priority import get_blocked_topics, score_topic_priority
from app.rules import QUESTION_TEMPLATES, VAGUE_TERMS

_MULTI_ITEM_QUESTION_TOPICS: frozenset[TopicType] = frozenset({"features", "integrations"})

_SEMANTIC_QUESTION_SIGNATURES: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("budget:budget_amount", re.compile(r"\b(?:budget|how\s+much\s+can\s+you\s+spend|financial\s+limit|available\s+budget|spend)\b", re.I)),
    ("deadline:target_date", re.compile(r"\b(?:deadline|launch\s+date|completion\s+date|project\s+timeline|expected\s+(?:date|delivery|timeline)|when\s+(?:do\s+you\s+need|should\s+(?:this|we\s+deliver)))\b", re.I)),
    ("style:visual_direction", re.compile(r"\b(?:colou?r\s+scheme|visual\s+style|reference\s+(?:websites?|links?)|kind\s+of\s+ui)\b", re.I)),
    ("payments:payment_methods", re.compile(r"\b(?:payment\s+(?:methods?|gateway)|how\s+should\s+(?:users|customers)\s+pay)\b", re.I)),
    ("definition_of_done:responsive", re.compile(r"\b(?:responsive|mobile\s+friendly)\b", re.I)),
    ("definition_of_done:security_controls", re.compile(r"\b(?:security\s+(?:controls?|requirements?)|should\s+the\s+application\s+be\s+secure)\b", re.I)),
)


def canonical_question_signature(topic: str, resolves: str, text: str) -> str:
    """Map paraphrased questions (e.g. budget synonyms) to one canonical deduplication key."""
    clean_res = resolves.strip().lower()
    if clean_res and ":" in clean_res:
        return clean_res
    for sig, pat in _SEMANTIC_QUESTION_SIGNATURES:
        if pat.search(text or ""):
            if sig.startswith(f"{topic}:") or topic in ("budget", "deadline", "style", "payments", "definition_of_done"):
                return sig
    norm_text = " ".join(re.findall(r"[a-z0-9]+", (text or "").lower()))
    return f"{topic.strip().lower()}:{clean_res or norm_text[:48]}"


def deduplicate_questions(questions: list[Question]) -> list[Question]:
    """Remove duplicate or paraphrased questions resolving the same canonical topic/detail."""
    seen_sigs: set[str] = set()
    seen_topics_scalar: set[str] = set()
    deduped: list[Question] = []
    for q in questions:
        sig = canonical_question_signature(q.topic, q.resolves, q.text)
        t_low = str(q.topic).lower()
        if sig in seen_sigs:
            continue
        if q.resolves == t_low and t_low in seen_topics_scalar:
            continue
        seen_sigs.add(sig)
        if not q.resolves or q.resolves == t_low:
            seen_topics_scalar.add(t_low)
        deduped.append(q)
    for idx, q in enumerate(deduped, start=1):
        q.id = f"q{idx}"
        q.priority = idx
    return deduped


def _question_text_for_topic(topic: TopicType, unclear_claims: list[Claim]) -> str:
    """Use contextual phrasing for undecided/urgent/vague claims before falling back to templates."""
    for claim in unclear_claims:
        q_lower = claim.quote.strip().lower()
        t_lower = f"{claim.quote} {claim.text}".lower()
        if topic == "budget" and any(k in t_lower for k in ("undecided", "not yet decided", "not finalized", "not finalised", "haven't finalized", "have not finalized", "hasn't been finalized", "yet to be determined", "discussed later", "discuss the budget later", "tbd", "decide nahi", "fix nahi", "baad mein")):
            return "You mentioned that the budget is undecided. Would you prefer a basic MVP estimate or an estimate for the complete feature set?"
        if topic == "deadline" and any(k in t_lower for k in ("asap", "urgent", "immediately", "quickly", "soon")):
            return "You mentioned that delivery is urgent. Is there a specific launch date we should plan around?"
        if topic == "deadline" and any(k in t_lower for k in ("flexible", "no rush", "no fixed", "whenever")):
            return "You mentioned the deadline is flexible. Is there a preferred target window we should keep in mind?"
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
    coverage: Optional[list[RequirementCoverageItem]] = None,
    intent: Optional[InputIntentResult] = None,
) -> list[Question]:
    """Generate top-N client questions sorted by dependency impact score and coverage.

    - Covered and excluded topics are suppressed (never re-asked).
    - Partially covered topics use targeted follow-up questions rather than generic repeats.
    - Conflicting topics are boosted to top priority with explicit conflict prompts.
    - Optional items remain non-blocking (required_for_readiness=False).
    """
    cov_by_topic: dict[TopicType, RequirementCoverageItem] = {
        c.topic: c for c in (coverage or [])
    }

    confirmed_scalar_topics: set[TopicType] = {
        c.topic
        for c in claims
        if c.label == "confirmed" and c.topic not in _MULTI_ITEM_QUESTION_TOPICS
    }

    open_topics: list[TopicType] = []
    seen: set[TopicType] = set()
    unclear_by_topic: dict[TopicType, list[Claim]] = {}

    # 1. Always surface conflicting topics first
    for item in coverage or []:
        if item.status == "conflicting" and item.topic not in seen:
            seen.add(item.topic)
            open_topics.append(item.topic)

    # 2. Partially covered topics (even if scalar confirmed with missing sub-detail, e.g., payments/security)
    for item in coverage or []:
        if item.status == "partially_covered" and not item.suppress_question and item.topic not in seen:
            seen.add(item.topic)
            open_topics.append(item.topic)

    # 3. Unclear / optional claims whose topic is NOT already covered/excluded
    for claim in claims:
        if claim.label == "unclear":
            cov = cov_by_topic.get(claim.topic)
            if cov is not None and cov.suppress_question:
                continue
            if cov is None and claim.topic in confirmed_scalar_topics:
                continue
            unclear_by_topic.setdefault(claim.topic, []).append(claim)
            if claim.topic not in seen:
                seen.add(claim.topic)
                open_topics.append(claim.topic)

    # 4. Missing topics
    for item in missing:
        cov = cov_by_topic.get(item.topic)
        if cov is not None and cov.suppress_question:
            continue
        if cov is None and item.topic in confirmed_scalar_topics:
            continue
        if item.topic not in seen:
            seen.add(item.topic)
            open_topics.append(item.topic)

    meta_by_topic: dict[TopicType, tuple[int, list[str], dict[str, str], str]] = {}
    if graph is not None and open_topics:
        _cp, meta_by_topic = build_critical_path(graph, open_topics)

    def _sort_key(topic: TopicType) -> tuple[int, int, str]:
        cov = cov_by_topic.get(topic)
        conflict_boost = 0 if (cov and cov.status == "conflicting") else (
            1 if not cov or cov.status != "optional" else 2
        )
        base_score = meta_by_topic[topic][0] if topic in meta_by_topic else score_topic_priority(topic)
        return (conflict_boost, -base_score, topic)

    ranked = sorted(open_topics, key=_sort_key)[:limit]

    questions: list[Question] = []
    for idx, topic in enumerate(ranked, start=1):
        template = QUESTION_TEMPLATES.get(topic, {})
        cov = cov_by_topic.get(topic)
        if topic in meta_by_topic:
            _score, blocked, impact_dict, explanation = meta_by_topic[topic]
        else:
            blocked = get_blocked_topics(topic)
            impact_dict = {"cost": "medium", "timeline": "medium", "complexity": "low"}
            explanation = template.get("why", "Clarifying this avoids rework.")

        if intent is not None and intent.category == "ambiguous_project" and topic == "goal":
            q_text = "What kind of application are you planning to build, and who will use it?"
            subtopic = "goal_and_audience"
            resolves = "goal:goal_and_audience"
        elif cov and cov.targeted_question:
            q_text = cov.targeted_question
            subtopic = cov.missing_details[0] if cov.missing_details else topic
            resolves = cov.resolves or topic
        else:
            q_text = _question_text_for_topic(topic, unclear_by_topic.get(topic, []))
            subtopic = cov.missing_details[0] if (cov and cov.missing_details) else topic
            resolves = cov.resolves if cov and cov.resolves else topic

        cov_status = cov.status if cov else ("unclear" if topic in unclear_by_topic else "missing")
        req_for_readiness = cov_status != "optional"

        questions.append(
            Question(
                id=f"q{idx}",
                topic=topic,
                text=q_text,
                priority=idx,
                why=template.get("why", "Clarifying this avoids rework."),
                blocks=blocked,
                scope_impact=template.get("scope_impact", ""),
                impact=impact_dict,
                explanation=explanation,
                subtopic=subtopic,
                resolves=resolves,
                required_for_readiness=req_for_readiness,
                coverage_status=cov_status,
            )
        )

    return deduplicate_questions(questions)
