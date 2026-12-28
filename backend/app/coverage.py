"""Topic & subtopic requirement coverage engine (Feature 1)."""

import re
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

from app.models import Change, Claim, MissingItem, RequestType, TopicType
from app.rules import has_hedge
from app.topics import ALL_TOPICS, REQUIRED_TOPICS_BY_TYPE

CoverageStatusType = Literal[
    "covered",
    "partially_covered",
    "missing",
    "unclear",
    "conflicting",
    "optional",
    "excluded",
]

_OPTIONAL_CUE_RE = re.compile(
    r"\b(?:optional|nice\s+to\s+have|would\s+be\s+nice|not\s+compulsory|if\s+time\s+permits|"
    r"phase\s*2|if\s+budget\s+allows|ho\s+toh\s+achha|zaroori\s+nahi|compulsory\s+nahi)\b",
    re.IGNORECASE,
)

_SPECIFIC_PAYMENT_METHOD_RE = re.compile(
    r"\b(?:upi|cards?|credit\s+cards?|debit\s+cards?|net\s*banking|stripe|razorpay|paypal|"
    r"apple\s*pay|google\s*pay|wallet|cod|cash\s+on\s+delivery|bank\s+transfer|invoice)\b",
    re.IGNORECASE,
)

_SECURITY_GENERIC_RE = re.compile(r"\b(?:secure|security|safe)\b", re.IGNORECASE)
_SECURITY_SPECIFIC_RE = re.compile(
    r"\b(?:https|ssl|tls|2fa|mfa|two[- ]?factor|oauth|rbac|role[- ]?based|encrypt(?:ed|ion)|"
    r"gdpr|hipaa|pci|soc\s*2|owasp|audit\s+logs?|password\s+(?:policy|hashing))\b",
    re.IGNORECASE,
)

_CONCRETE_STYLE_VISUAL_RE = re.compile(
    r"(?:#[0-9a-fA-F]{3,8}\b|"
    r"\b(?:colou?r\s*(?:scheme|palette|theme)|palette|dark\s+theme|light\s+theme|"
    r"dark\s+blue|navy\s+blue|white|black|blue|green|red|purple|teal|pastel|monochrome|"
    r"typography|font|sans-serif|serif|minimal\s+[a-z\s]+\s+and\s+[a-z]+)\b|"
    r"https?://\S+)",
    re.IGNORECASE,
)

_TARGETED_QUESTION_MAP: dict[tuple[str, str], str] = {
    ("payments", "payment_methods"): (
        "Which payment methods or gateway should be supported (such as UPI, cards, net banking, Stripe, or Razorpay)?"
    ),
    ("definition_of_done", "security_controls"): (
        "Which specific security controls are required (such as HTTPS, role-based access, 2FA, or GDPR compliance)?"
    ),
    ("budget", "budget_scope_inclusions"): (
        "Are domain, hosting, and ongoing maintenance included within the stated budget or billed separately?"
    ),
}


class SubtopicCoverage(BaseModel):
    """Granular subtopic coverage status with grounding quotes."""

    subtopic: str
    status: CoverageStatusType
    evidence_quotes: list[str] = Field(default_factory=list)
    missing_detail: Optional[str] = None


class RequirementCoverageItem(BaseModel):
    """Topic-level coverage assessment built strictly from validated claims & exclusions."""

    topic: TopicType
    status: CoverageStatusType
    covered_details: list[str] = Field(default_factory=list)
    missing_details: list[str] = Field(default_factory=list)
    subtopics: list[SubtopicCoverage] = Field(default_factory=list)
    evidence_quotes: list[str] = Field(default_factory=list)
    optional_quotes: list[str] = Field(default_factory=list)
    excluded_quotes: list[str] = Field(default_factory=list)
    suppress_question: bool = False
    targeted_question: Optional[str] = None
    resolves: str = ""


def _is_optional_claim(claim: Claim) -> bool:
    if claim.label != "unclear":
        return False
    combined = f"{claim.quote} {claim.text} {claim.reason}"
    return bool(_OPTIONAL_CUE_RE.search(combined))


def _dedupe_strs(items: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for item in items:
        clean = item.strip()
        low = clean.lower()
        if clean and low not in seen:
            seen.add(low)
            out.append(clean)
    return out


def compute_requirement_coverage(
    request_type: RequestType,
    claims: list[Claim],
    excluded: list[Claim],
    missing: list[MissingItem],
    changes: list[Change] = (),
) -> list[RequirementCoverageItem]:
    """Derive topic & subtopic requirement coverage without inventing ungrounded scope."""
    confirmed_by_topic: dict[TopicType, list[Claim]] = {}
    unclear_by_topic: dict[TopicType, list[Claim]] = {}
    optional_by_topic: dict[TopicType, list[Claim]] = {}
    excluded_by_topic: dict[TopicType, list[Claim]] = {}

    for c in claims:
        if c.label == "confirmed":
            confirmed_by_topic.setdefault(c.topic, []).append(c)
        elif _is_optional_claim(c):
            optional_by_topic.setdefault(c.topic, []).append(c)
        else:
            unclear_by_topic.setdefault(c.topic, []).append(c)

    for e in excluded:
        excluded_by_topic.setdefault(e.topic, []).append(e)

    open_conflicts: dict[TopicType, list[Change]] = {}
    for ch in changes or []:
        if ch.type == "contradiction" and not ch.resolution:
            open_conflicts.setdefault(ch.topic, []).append(ch)

    missing_set = {m.topic for m in missing}
    required_topics = list(REQUIRED_TOPICS_BY_TYPE[request_type])

    ordered_topics: list[TopicType] = list(required_topics)
    for t in ALL_TOPICS:
        if (
            t not in ordered_topics
            and (
                t in confirmed_by_topic
                or t in unclear_by_topic
                or t in optional_by_topic
                or t in excluded_by_topic
                or t in open_conflicts
                or t in missing_set
            )
        ):
            ordered_topics.append(t)

    coverage_items: list[RequirementCoverageItem] = []

    for topic in ordered_topics:
        conf_list = confirmed_by_topic.get(topic, [])
        unc_list = unclear_by_topic.get(topic, [])
        opt_list = optional_by_topic.get(topic, [])
        excl_list = excluded_by_topic.get(topic, [])
        conf_quotes = _dedupe_strs([c.quote for c in conf_list])
        unc_quotes = _dedupe_strs([c.quote for c in unc_list])
        opt_quotes = _dedupe_strs([c.quote for c in opt_list])
        excl_quotes = _dedupe_strs([e.quote for e in excl_list])
        conflicts = open_conflicts.get(topic, [])

        subtopics: list[SubtopicCoverage] = []
        covered_details: list[str] = list(conf_quotes)
        missing_details: list[str] = []
        targeted_question: Optional[str] = None
        suppress_question = False
        resolves = topic

        # 1. Open contradiction always takes highest precedence -> conflicting
        if conflicts:
            ch = conflicts[0]
            old_q = ch.old.quote if ch.old and ch.old.quote else (ch.old.value if ch.old else "earlier statement")
            new_q = ch.new.quote or ch.new.value
            status: CoverageStatusType = "conflicting"
            missing_details = ["conflict_resolution"]
            resolves = f"{topic}:conflict"
            targeted_question = (
                f"Conflicting statements exist for {topic.replace('_', ' ')} "
                f"('{old_q}' vs '{new_q}'). Which requirement should apply?"
            )
            subtopics.append(
                SubtopicCoverage(
                    subtopic="conflict_resolution",
                    status="conflicting",
                    evidence_quotes=_dedupe_strs([q for q in (old_q, new_q) if q]),
                    missing_detail="Resolve conflicting requirement values",
                )
            )

        # 2. Confirmed claims exist -> check subtopic completeness for partial coverage rules
        elif conf_list:
            status = "covered"
            suppress_question = True

            if topic == "payments":
                joined = " ".join(c.quote + " " + c.text for c in conf_list)
                if _SPECIFIC_PAYMENT_METHOD_RE.search(joined):
                    subtopics.append(
                        SubtopicCoverage(
                            subtopic="payment_methods",
                            status="covered",
                            evidence_quotes=conf_quotes,
                        )
                    )
                else:
                    status = "partially_covered"
                    suppress_question = False
                    missing_details = ["payment_methods"]
                    resolves = "payments:payment_methods"
                    targeted_question = _TARGETED_QUESTION_MAP[("payments", "payment_methods")]
                    subtopics.extend(
                        [
                            SubtopicCoverage(
                                subtopic="payment_capability",
                                status="covered",
                                evidence_quotes=conf_quotes,
                            ),
                            SubtopicCoverage(
                                subtopic="payment_methods",
                                status="missing",
                                missing_detail="Specify payment gateway or methods (e.g., UPI, cards, Stripe).",
                            ),
                        ]
                    )

            elif topic == "definition_of_done":
                joined = " ".join(c.quote + " " + c.text for c in conf_list)
                has_generic_sec = bool(_SECURITY_GENERIC_RE.search(joined))
                has_specific_sec = bool(_SECURITY_SPECIFIC_RE.search(joined))
                if has_generic_sec and not has_specific_sec:
                    status = "partially_covered"
                    suppress_question = False
                    missing_details = ["security_controls"]
                    resolves = "definition_of_done:security_controls"
                    targeted_question = _TARGETED_QUESTION_MAP[("definition_of_done", "security_controls")]
                    subtopics.extend(
                        [
                            SubtopicCoverage(
                                subtopic="security_intent",
                                status="covered",
                                evidence_quotes=conf_quotes,
                            ),
                            SubtopicCoverage(
                                subtopic="security_controls",
                                status="missing",
                                missing_detail="Specify concrete security requirements or compliance checks.",
                            ),
                        ]
                    )
                else:
                    subtopics.append(
                        SubtopicCoverage(
                            subtopic="acceptance_criteria",
                            status="covered",
                            evidence_quotes=conf_quotes,
                        )
                    )

            elif topic == "style":
                joined = " ".join(conf_quotes)
                subtopics.append(
                    SubtopicCoverage(
                        subtopic="visual_direction",
                        status="covered",
                        evidence_quotes=conf_quotes,
                    )
                )
                # Even if an extra hedged style claim exists without concrete visual specifics, concrete confirmation satisfies scalar style
                if _CONCRETE_STYLE_VISUAL_RE.search(joined):
                    suppress_question = True

            elif topic == "budget":
                subtopics.append(
                    SubtopicCoverage(
                        subtopic="budget_amount",
                        status="covered",
                        evidence_quotes=conf_quotes,
                    )
                )
                hosting_missing = (
                    "hosting" in missing_set
                    and "hosting" not in confirmed_by_topic
                    and "hosting" not in excluded_by_topic
                )
                maint_missing = (
                    "maintenance" in missing_set
                    and "maintenance" not in confirmed_by_topic
                    and "maintenance" not in excluded_by_topic
                )
                if hosting_missing or maint_missing:
                    missing_details.append("budget_scope_inclusions")
                    subtopics.append(
                        SubtopicCoverage(
                            subtopic="budget_scope_inclusions",
                            status="missing",
                            missing_detail="Hosting/maintenance inclusion in budget is not yet specified.",
                        )
                    )

            elif topic == "features":
                # If confirmed core features exist AND no unclear non-optional feature items remain, features are covered
                non_opt_unclear = [u for u in unc_list]
                if non_opt_unclear:
                    status = "partially_covered"
                    suppress_question = False
                    unc_item = non_opt_unclear[0].quote
                    missing_details = [f"clarify:{unc_item}"]
                    resolves = f"features:{unc_item.lower()}"
                    targeted_question = (
                        f"You mentioned '{unc_item}' tentatively — should it be included in this release or excluded?"
                    )
                else:
                    subtopics.append(
                        SubtopicCoverage(
                            subtopic="core_features",
                            status="covered",
                            evidence_quotes=conf_quotes,
                        )
                    )

            else:
                subtopics.append(
                    SubtopicCoverage(
                        subtopic=topic,
                        status="covered",
                        evidence_quotes=conf_quotes,
                    )
                )

        # 3. Excluded only (not confirmed) -> excluded, NEVER ask if required
        elif excl_list and not unc_list and not opt_list:
            status = "excluded"
            suppress_question = True
            subtopics.append(
                SubtopicCoverage(
                    subtopic=topic,
                    status="excluded",
                    evidence_quotes=excl_quotes,
                )
            )

        # 4. Explicitly optional / nice-to-have -> preserve optional status (not a blocker)
        elif opt_list and not unc_list:
            status = "optional"
            suppress_question = False
            missing_details = [f"optional_confirmation:{opt_quotes[0]}"]
            resolves = f"{topic}:optional"
            targeted_question = (
                f"You marked '{opt_quotes[0]}' as optional — should we keep it in v1 if scope allows or defer to Phase 2?"
            )
            subtopics.append(
                SubtopicCoverage(
                    subtopic=topic,
                    status="optional",
                    evidence_quotes=opt_quotes,
                )
            )

        # 5. Unclear / hedged / vague / hypothetical claims
        elif unc_list:
            status = "unclear"
            suppress_question = False
            missing_details = [f"clarify:{unc_quotes[0]}"]
            resolves = f"{topic}:clarify"
            subtopics.append(
                SubtopicCoverage(
                    subtopic=topic,
                    status="unclear",
                    evidence_quotes=unc_quotes,
                )
            )

        # 6. Missing topic
        else:
            status = "missing"
            suppress_question = False
            missing_details = [topic]
            resolves = topic
            if topic == "hosting" and "budget" in confirmed_by_topic:
                raw_b = confirmed_by_topic["budget"][0].quote.strip()
                clean_b = re.sub(r"^(?:budget\s+(?:is|of|around|under|max)\s*:?\s*)", "", raw_b, flags=re.IGNORECASE).strip() or raw_b
                targeted_question = (
                    f"Where will this be hosted, and are domain/hosting costs separate from the stated budget ({clean_b})?"
                )
            subtopics.append(
                SubtopicCoverage(
                    subtopic=topic,
                    status="missing",
                    missing_detail=f"No confirmed requirement found for {topic.replace('_', ' ')}.",
                )
            )

        coverage_items.append(
            RequirementCoverageItem(
                topic=topic,
                status=status,
                covered_details=covered_details,
                missing_details=missing_details,
                subtopics=subtopics,
                evidence_quotes=_dedupe_strs(conf_quotes + unc_quotes + opt_quotes),
                optional_quotes=opt_quotes,
                excluded_quotes=excl_quotes,
                suppress_question=suppress_question,
                targeted_question=targeted_question,
                resolves=resolves,
            )
        )

    return coverage_items
