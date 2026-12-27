"""Non-mutating decision-impact sandbox (B2) powered by canonical dependency graph."""

from copy import deepcopy
from typing import Any, Literal, Optional
from pydantic import BaseModel, Field

from app.deps.graph import DependencyGraph, build_dependency_graph
from app.deps.impact import build_critical_path, evaluate_risks
from app.missing import detect_request_type, find_missing_topics
from app.models import Claim, Question, TopicType
from app.questions import build_questions
from app.topics import ALL_TOPICS

_ALL_TOPICS_SET = frozenset(ALL_TOPICS)


class ImpactSandboxRequest(BaseModel):
    """POST /impact/sandbox input payload."""

    claims: list[Claim] = Field(default_factory=list)
    excluded: list[Claim] = Field(default_factory=list)
    action: Literal["add", "remove", "toggle_optional"]
    topic: TopicType
    value: str = Field(..., min_length=1, max_length=200)
    baseline_status: Literal["draft", "approved"] = "draft"
    request_type: Optional[Literal["website", "app", "design", "other"]] = None


class SandboxEdgeSummary(BaseModel):
    """Edge comparison item between baseline and hypothetical graph."""

    from_node: str
    to: str
    relation: str
    effect: str
    level: str
    why: str


class ImpactSandboxResponse(BaseModel):
    """Hypothetical non-mutating what-if preview comparing dependency edges & blockers."""

    hypothetical: bool = True
    mutates_snapshot: bool = False
    confirmed_exclusions_preserved: bool = True
    baseline_status: str
    proposed_label: Literal["confirmed", "unclear", "excluded"]
    before_graph: dict[str, Any]
    after_graph: dict[str, Any]
    added_nodes: list[str] = Field(default_factory=list)
    removed_nodes: list[str] = Field(default_factory=list)
    added_edges: list[SandboxEdgeSummary] = Field(default_factory=list)
    removed_edges: list[SandboxEdgeSummary] = Field(default_factory=list)
    before_blocked_questions: list[str] = Field(default_factory=list)
    after_blocked_questions: list[str] = Field(default_factory=list)
    impact_reasons: list[str] = Field(default_factory=list)
    risks: list[dict[str, Any]] = Field(default_factory=list)


def _edge_sig(edge_dict: dict[str, Any]) -> tuple[str, str, str]:
    return (
        str(edge_dict.get("from", "")),
        str(edge_dict.get("to", "")),
        str(edge_dict.get("relation", "")),
    )


def preview_impact_sandbox(payload: ImpactSandboxRequest) -> ImpactSandboxResponse:
    """Preview hypothetical inclusion/removal without mutating any saved claims or approved baseline."""
    base_claims = deepcopy(payload.claims)
    base_excluded = deepcopy(payload.excluded)

    combined_text = " ".join(c.quote for c in base_claims + base_excluded) or payload.value
    req_type = payload.request_type or detect_request_type(combined_text, base_claims)

    base_missing = find_missing_topics(req_type, base_claims, base_excluded)
    before_graph = build_dependency_graph(req_type, base_claims, base_excluded, base_missing)
    before_questions = build_questions(base_claims, base_missing, graph=before_graph)

    # Apply hypothetical modification on a fresh copy ONLY
    after_claims = deepcopy(base_claims)
    after_excluded = deepcopy(base_excluded)
    val_clean = payload.value.strip()

    if payload.action == "remove":
        after_claims = [
            c
            for c in after_claims
            if not (c.topic == payload.topic and val_clean.lower() in c.quote.lower())
        ]
        if len(after_claims) == len(base_claims):
            # Remove first claim matching topic if exact value substring didn't match
            removed_once = False
            filtered_claims: list[Claim] = []
            for c in after_claims:
                if not removed_once and c.topic == payload.topic:
                    removed_once = True
                    continue
                filtered_claims.append(c)
            after_claims = filtered_claims
        proposed_label: Literal["confirmed", "unclear", "excluded"] = "excluded"
        after_excluded.append(
            Claim(
                id=f"sim_e{len(after_excluded) + 1}",
                topic=payload.topic,
                label="excluded",
                text=f"Hypothetical removal: {val_clean}",
                quote=val_clean,
                start=0,
                end=max(1, len(val_clean)),
                reason="Hypothetical sandbox preview (not saved)",
                confidence=0.5,
            )
        )
    else:
        # Strict guardrail: toggle_optional OR add NEVER promotes an unapproved hypothetical item to confirmed scope
        # when optional/hypothetical — toggle_optional is always 'unclear'.
        proposed_label = "unclear" if payload.action == "toggle_optional" else "unclear"
        after_claims.append(
            Claim(
                id=f"sim_c{len(after_claims) + 1}",
                topic=payload.topic,
                label=proposed_label,
                text=f"Hypothetical option: {val_clean}",
                quote=val_clean,
                start=0,
                end=max(1, len(val_clean)),
                reason="Hypothetical sandbox preview (not confirmed client scope)",
                confidence=0.5,
            )
        )

    # For hypothetical add / toggle_optional on an excluded topic, preview downstream graph impact
    # without erasing base_excluded or confirming the optional item.
    graph_excluded = (
        [e for e in after_excluded if e.topic != payload.topic]
        if payload.action in ("add", "toggle_optional")
        else after_excluded
    )
    after_missing = find_missing_topics(req_type, after_claims, graph_excluded)
    after_graph = build_dependency_graph(req_type, after_claims, graph_excluded, after_missing)
    after_questions = build_questions(after_claims, after_missing, graph=after_graph)
    after_risks = evaluate_risks(req_type, after_claims, graph_excluded, after_missing, after_graph)

    b_dict = before_graph.model_dump(by_alias=True)
    a_dict = after_graph.model_dump(by_alias=True)

    b_nodes = {n["id"] for n in b_dict["nodes"]}
    a_nodes = {n["id"] for n in a_dict["nodes"]}
    added_nodes = sorted(a_nodes - b_nodes)
    removed_nodes = sorted(b_nodes - a_nodes)

    b_edges_map = {_edge_sig(e): e for e in b_dict["edges"]}
    a_edges_map = {_edge_sig(e): e for e in a_dict["edges"]}

    added_edges = [
        SandboxEdgeSummary(
            from_node=e["from"],
            to=e["to"],
            relation=e["relation"],
            effect=e["effect"],
            level=e["level"],
            why=e["why"],
        )
        for sig, e in a_edges_map.items()
        if sig not in b_edges_map
    ]
    removed_edges = [
        SandboxEdgeSummary(
            from_node=e["from"],
            to=e["to"],
            relation=e["relation"],
            effect=e["effect"],
            level=e["level"],
            why=e["why"],
        )
        for sig, e in b_edges_map.items()
        if sig not in a_edges_map
    ]

    impact_reasons = [edge.why for edge in added_edges] + [
        rk.why for rk in after_risks
    ]

    return ImpactSandboxResponse(
        hypothetical=True,
        mutates_snapshot=False,
        confirmed_exclusions_preserved=all(
            any(e.topic == orig.topic and e.quote == orig.quote for e in after_excluded)
            for orig in base_excluded
        ),
        baseline_status=payload.baseline_status,
        proposed_label=proposed_label,
        before_graph=b_dict,
        after_graph=a_dict,
        added_nodes=added_nodes,
        removed_nodes=removed_nodes,
        added_edges=added_edges,
        removed_edges=removed_edges,
        before_blocked_questions=[q.topic for q in before_questions if q.blocks],
        after_blocked_questions=[q.topic for q in after_questions if q.blocks],
        impact_reasons=list(dict.fromkeys(impact_reasons)),
        risks=[rk.model_dump() for rk in after_risks],
    )
