"""Dependency scoring, critical path, data-driven risk rules, and change impact evaluator."""

import re
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

from app.deps.graph import DependencyGraph, build_dependency_graph
from app.deps.schema import KnowledgeBase, load_knowledge_base
from app.models import Claim, MissingItem, RequestType, TopicType
from app.priority import DEPENDENCY_MAP, get_blocked_topics
from app.rules import QUESTION_TEMPLATES
from app.topics import get_topic_importance

LevelType = Literal["low", "medium", "high"]
_IMPORTANCE_WEIGHT: dict[str, int] = {"high": 3, "medium": 2, "low": 1}
_EFFECT_WEIGHT: dict[str, int] = {"high": 3, "medium": 2, "low": 1}


class CriticalPathItem(BaseModel):
    """Unresolved decision ordered by dependency impact."""

    topic: str
    unblocks: list[str] = Field(default_factory=list)
    score: int


class RiskItem(BaseModel):
    """Early planning risk surfaced deterministically from claims and exclusions."""

    id: str
    severity: LevelType
    title: str
    why: str
    quotes: list[str] = Field(default_factory=list)


class ImpactAffect(BaseModel):
    """Single affected topic from a scope change."""

    topic: str
    level: LevelType
    why: str


_HIGH_COMPLEXITY_IDS: frozenset[str] = frozenset(
    {"accounts", "payments", "admin_panel", "mobile_app_store", "realtime_chat", "ai_features", "multilingual"}
)


def _transitive_unresolved(start_id: str, graph: DependencyGraph, unresolved_ids: set[str]) -> list[str]:
    adj: dict[str, list[str]] = {}
    for edge in graph.edges:
        if edge.from_node != edge.to:
            adj.setdefault(edge.from_node, []).append(edge.to)

    visited: set[str] = {start_id}
    queue = list(adj.get(start_id, []))
    unblocked: list[str] = []
    seen_out: set[str] = set()
    while queue:
        curr = queue.pop(0)
        if curr in visited:
            continue
        visited.add(curr)
        if curr in unresolved_ids and curr not in seen_out:
            seen_out.add(curr)
            unblocked.append(curr)
        queue.extend(adj.get(curr, []))
    return unblocked


def score_unresolved_topic(
    topic: TopicType,
    graph: DependencyGraph,
    unresolved_ids: set[str],
    kb: KnowledgeBase,
) -> tuple[int, list[str], dict[str, str], str]:
    """Compute importance + 2*transitive_unresolved + effect_weights + qualitative impact."""
    importance = get_topic_importance(topic)
    imp_weight = _IMPORTANCE_WEIGHT.get(importance, 1)
    transitive = _transitive_unresolved(topic, graph, unresolved_ids)
    # Also ensure base direct dependencies are reflected
    for direct in get_blocked_topics(topic):
        if direct not in transitive and direct != topic:
            transitive.append(direct)

    kb_by_id = kb.by_id()
    kb_item = kb_by_id.get(topic)
    cost_lvl = "low"
    time_lvl = "low"
    comp_lvl = "low"
    effect_sum = 0

    lvl_rank = {"low": 1, "medium": 2, "high": 3}

    for edge in graph.edges:
        if edge.from_node == topic:
            if edge.effect == "cost" and lvl_rank[edge.level] > lvl_rank[cost_lvl]:
                cost_lvl = edge.level
            if edge.effect == "timeline" and lvl_rank[edge.level] > lvl_rank[time_lvl]:
                time_lvl = edge.level
            if edge.effect in ("complexity", "compliance", "hosting") and lvl_rank[edge.level] > lvl_rank[comp_lvl]:
                comp_lvl = edge.level
            if edge.effect in ("cost", "timeline", "complexity"):
                effect_sum += _EFFECT_WEIGHT.get(edge.level, 1)

    if kb_item:
        for aff in kb_item.affects:
            if aff.effect == "cost" and lvl_rank[aff.level] > lvl_rank[cost_lvl]:
                cost_lvl = aff.level
            if aff.effect == "timeline" and lvl_rank[aff.level] > lvl_rank[time_lvl]:
                time_lvl = aff.level
            if aff.effect in ("complexity", "compliance", "hosting") and lvl_rank[aff.level] > lvl_rank[comp_lvl]:
                comp_lvl = aff.level

    # Keep 'goal' prioritized cleanly when ambiguous websites lack goal
    goal_bonus = 2 if topic == "goal" else 0
    score = imp_weight + 2 * len(transitive) + min(effect_sum, 9) + goal_bonus

    template_why = QUESTION_TEMPLATES.get(topic, {}).get("why", "Clarifying this reduces downstream rework.")
    if transitive:
        readable = ", ".join(t.replace("_", " ") for t in transitive[:3])
        explanation = f"Answering this unblocks {readable}. {template_why}"
    else:
        explanation = template_why

    impact = {"cost": cost_lvl, "timeline": time_lvl, "complexity": comp_lvl}
    return score, transitive, impact, explanation


def build_critical_path(
    graph: DependencyGraph,
    unresolved_topics: list[TopicType],
    kb: Optional[KnowledgeBase] = None,
) -> tuple[list[CriticalPathItem], dict[TopicType, tuple[int, list[str], dict[str, str], str]]]:
    """Rank unresolved decisions descending by score and return per-topic metadata."""
    if kb is None:
        kb = load_knowledge_base()
    unresolved_ids: set[str] = {n.id for n in graph.nodes if n.state in ("missing", "unclear", "implied")} | set(unresolved_topics)
    meta: dict[TopicType, tuple[int, list[str], dict[str, str], str]] = {}
    items: list[CriticalPathItem] = []

    for topic in unresolved_topics:
        score, unblocks, impact, explanation = score_unresolved_topic(topic, graph, unresolved_ids, kb)
        meta[topic] = (score, unblocks, impact, explanation)
        items.append(CriticalPathItem(topic=topic, unblocks=unblocks, score=score))

    items.sort(key=lambda item: (-item.score, item.topic))
    return items, meta


def evaluate_risks(
    request_type: RequestType,
    claims: list[Claim],
    excluded: list[Claim],
    missing: list[MissingItem],
    graph: DependencyGraph,
) -> list[RiskItem]:
    """Evaluate data-driven risk rules against grounded claims, exclusions, and missing decisions."""
    risks: list[RiskItem] = []
    unclear = [c for c in claims if c.label == "unclear"]
    confirmed = [c for c in claims if c.label == "confirmed"]
    confirmed_topics = {c.topic for c in confirmed}
    missing_topics = {m.topic for m in missing}
    unclear_topics = {c.topic for c in unclear}
    excl_by_topic: dict[str, list[Claim]] = {}
    for e in excluded:
        excl_by_topic.setdefault(e.topic, []).append(e)

    # Rule 1: Tentative feature with a conflicting exclusion on the same topic
    for c in unclear:
        if c.topic in excl_by_topic:
            ex = excl_by_topic[c.topic][0]
            risks.append(
                RiskItem(
                    id=f"risk-conflict-{c.topic}",
                    severity="high",
                    title=f"{c.topic.replace('_', ' ').title()} is tentative while also excluded",
                    why="Both a tentative request and an explicit exclusion were detected; confirm scope before quoting.",
                    quotes=[c.quote, ex.quote],
                )
            )

    # Rule 2: Fixed or short deadline with multiple unclear items or high-complexity scope
    deadline_claim = next((c for c in confirmed if c.topic == "deadline"), None)
    if deadline_claim and (len(unclear) >= 2 or any(n.id in _HIGH_COMPLEXITY_IDS and n.state == "confirmed" for n in graph.nodes)):
        risks.append(
            RiskItem(
                id="risk-deadline-complexity",
                severity="high",
                title="Target timeline alongside unresolved or high-complexity scope",
                why="Delivering multi-part features against a fixed date requires early scope prioritization.",
                quotes=[deadline_claim.quote] + [c.quote for c in unclear[:2]],
            )
        )

    # Rule 3: Missing or unclear budget alongside high-complexity features/accounts/payments
    high_nodes = [n for n in graph.nodes if n.id in _HIGH_COMPLEXITY_IDS and n.state == "confirmed" and n.quote]
    if ("budget" in missing_topics or "budget" in unclear_topics) and high_nodes:
        risks.append(
            RiskItem(
                id="risk-unbounded-budget",
                severity="high",
                title="High-complexity scope requested without an approved budget",
                why="Features like accounts, payments, or admin panels drive significant engineering effort; establish a budget range early.",
                quotes=[n.quote for n in high_nodes[:3] if n.quote],
            )
        )

    # Rule 4: App features requested without chosen platform
    if (request_type == "app" or "mobile_app_store" in {n.id for n in graph.nodes}) and (
        "platform" in missing_topics or "platform" in unclear_topics
    ):
        app_quote = next((c.quote for c in confirmed if c.topic == "deliverable"), None)
        risks.append(
            RiskItem(
                id="risk-missing-platform",
                severity="medium",
                title="App features requested without selecting target platform",
                why="Whether the build targets web, iOS, Android, or cross-platform determines stack and testing effort.",
                quotes=[app_quote] if app_quote else [],
            )
        )

    # Rule 5: Accounts present without hosting or privacy/compliance decisions
    acc_claim = next((c for c in claims if c.topic == "accounts" and c.label != "excluded"), None)
    if acc_claim and ("hosting" in missing_topics or "definition_of_done" in missing_topics):
        risks.append(
            RiskItem(
                id="risk-accounts-infra",
                severity="medium",
                title="User accounts requested without hosting or compliance details",
                why="User accounts imply database persistence, password recovery, and privacy handling.",
                quotes=[acc_claim.quote],
            )
        )

    # Rule 6: Tentative high-impact unclear feature alone (non-zero visibility on simple cases like D2)
    if not risks and unclear:
        first_unclear = unclear[0]
        risks.append(
            RiskItem(
                id=f"risk-unclear-{first_unclear.topic}",
                severity="low",
                title=f"Unclear {first_unclear.topic.replace('_', ' ')} wording may expand scope",
                why="Clarifying tentative or subjective wording before build avoids unexpected rework.",
                quotes=[first_unclear.quote],
            )
        )

    return risks


def compute_change_impact(
    requirements: list[dict[str, Any]],
    change: dict[str, Any],
    kb: Optional[KnowledgeBase] = None,
) -> tuple[list[ImpactAffect], str]:
    """Explain downstream topics affected when a requirement changes (used by POST /impact & /history/diff)."""
    if kb is None:
        kb = load_knowledge_base()
    topic = str(change.get("topic", "")).strip().lower()
    before_val = str(change.get("from", "")).strip()
    after_val = str(change.get("to", "")).strip()

    kb_by_id = kb.by_id()
    item = kb_by_id.get(topic)
    affects: list[ImpactAffect] = []
    seen_targets: set[str] = set()

    if item:
        for aff in item.affects:
            seen_targets.add(aff.target)
            affects.append(ImpactAffect(topic=aff.target, level=aff.level, why=aff.why))

    for target in DEPENDENCY_MAP.get(topic, ()):  # type: ignore[arg-type]
        if target in seen_targets:
            continue
        seen_targets.add(target)
        affects.append(
            ImpactAffect(
                topic=target,
                level="medium",
                why=f"Changing {topic.replace('_', ' ')} typically shifts {target.replace('_', ' ')} requirements.",
            )
        )

    # Domain-specific boost when scale clearly increases (e.g., pages 3 -> 5)
    if topic == "pages" and before_val and after_val:
        nums_before = re.findall(r"\d+", before_val)
        nums_after = re.findall(r"\d+", after_val)
        if nums_before and nums_after and int(nums_after[0]) > int(nums_before[0]):
            for t in ("content", "budget", "deadline"):
                if t not in seen_targets:
                    seen_targets.add(t)
                    affects.append(
                        ImpactAffect(
                            topic=t,
                            level="medium",
                            why=f"Expanding pages from {nums_before[0]} to {nums_after[0]} affects {t}.",
                        )
                    )

    if not affects:
        affects.append(
            ImpactAffect(
                topic=topic or "scope",
                level="low",
                why="Review this change against existing deliverables and timeline before approval.",
            )
        )

    top_topics = ", ".join(a.topic.replace("_", " ") for a in affects[:3])
    summary = f"Changing {topic.replace('_', ' ')} affects {top_topics}."
    return affects, summary
