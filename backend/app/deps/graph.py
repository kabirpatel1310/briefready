"""Knowledge-base-driven dependency graph builder (strictly grounded, cycle-safe)."""

from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.deps.schema import KnowledgeBase, KnowledgeItem, load_knowledge_base
from app.models import Claim, MissingItem, RequestType, TopicType
from app.priority import DEPENDENCY_MAP
from app.topics import TOPIC_DISPLAY_NAMES

GraphNodeState = Literal["confirmed", "unclear", "missing", "excluded", "implied"]
MAX_GRAPH_NODES = 60

# Causal ordering for Step 5 dependency edges so upstream scope/architecture
# points to downstream cost/timeline constraints without creating reverse cycles.
_CAUSAL_TOPIC_ORDER: tuple[TopicType, ...] = (
    "deliverable",
    "goal",
    "audience",
    "platform",
    "style",
    "payments",
    "accounts",
    "integrations",
    "pages",
    "content",
    "features",
    "hosting",
    "maintenance",
    "budget",
    "deadline",
    "definition_of_done",
    "exclusions",
)


def _would_create_cycle(src: str, dst: str, adj: dict[str, set[str]]) -> bool:
    """Return True if adding directed edge src -> dst would introduce a cycle."""
    if src == dst:
        return True
    visited: set[str] = set()
    stack = [dst]
    while stack:
        curr = stack.pop()
        if curr == src:
            return True
        if curr in visited:
            continue
        visited.add(curr)
        stack.extend(adj.get(curr, ()))
    return False


class GraphNode(BaseModel):
    """Single node in the dependency graph."""

    id: str
    label: str
    kind: Literal["feature", "technical", "constraint", "decision"]
    state: GraphNodeState
    quote: Optional[str] = None
    implied_by: Optional[str] = None


class GraphEdge(BaseModel):
    """Directed relationship edge in the dependency graph."""

    model_config = ConfigDict(populate_by_name=True)

    from_node: str = Field(..., alias="from", serialization_alias="from")
    to: str
    relation: Literal["requires", "blocks", "affects"]
    effect: Literal["cost", "timeline", "complexity", "content", "hosting", "compliance"]
    level: Literal["low", "medium", "high"]
    why: str


class DependencyGraph(BaseModel):
    """Nodes and directed edges representing requirement dependencies."""

    nodes: list[GraphNode] = Field(default_factory=list)
    edges: list[GraphEdge] = Field(default_factory=list)


def _node_kind_for_topic(topic: TopicType, kb_by_id: dict[str, KnowledgeItem]) -> Literal["feature", "technical", "constraint", "decision"]:
    item = kb_by_id.get(topic)
    if item:
        return item.kind
    if topic in ("features", "accounts", "payments", "integrations"):
        return "feature"
    if topic in ("budget", "deadline", "exclusions"):
        return "constraint"
    return "decision"


def _effect_for_pair(src: str, dst: str) -> Literal["cost", "timeline", "complexity", "content", "hosting", "compliance"]:
    if dst in ("budget",):
        return "cost"
    if dst in ("deadline",):
        return "timeline"
    if dst in ("hosting", "maintenance"):
        return "hosting"
    if dst in ("content", "pages", "style"):
        return "content"
    if dst in ("privacy_policy", "definition_of_done"):
        return "compliance"
    return "complexity"


def build_dependency_graph(
    request_type: RequestType,
    claims: list[Claim],
    excluded: list[Claim],
    missing: list[MissingItem],
    kb: Optional[KnowledgeBase] = None,
) -> DependencyGraph:
    """Build bounded dependency graph from validated claims, missing topics, and KB rules."""
    if kb is None:
        kb = load_knowledge_base()
    kb_by_id = kb.by_id()

    nodes_by_id: dict[str, GraphNode] = {}
    edges: list[GraphEdge] = []
    seen_edges: set[tuple[str, str, str]] = set()
    adj: dict[str, set[str]] = {}
    active_kb_matches: list[tuple[KnowledgeItem, str]] = []
    excluded_topics = {e.topic for e in excluded}
    confirmed_topics = {c.topic for c in claims if c.label == "confirmed"}

    def add_node(node: GraphNode) -> None:
        if node.id in nodes_by_id:
            existing = nodes_by_id[node.id]
            # Preserve confirmed > unclear > missing > implied, excluded always explicit
            rank = {"excluded": 5, "confirmed": 4, "unclear": 3, "missing": 2, "implied": 1}
            if rank[node.state] > rank[existing.state]:
                nodes_by_id[node.id] = node
            return
        if len(nodes_by_id) >= MAX_GRAPH_NODES:
            return
        nodes_by_id[node.id] = node

    def add_edge(edge: GraphEdge) -> None:
        if edge.from_node == edge.to:
            return
        if edge.from_node not in nodes_by_id or edge.to not in nodes_by_id:
            return
        key = (edge.from_node, edge.to, edge.relation)
        if key in seen_edges:
            return
        if _would_create_cycle(edge.from_node, edge.to, adj):
            return
        seen_edges.add(key)
        adj.setdefault(edge.from_node, set()).add(edge.to)
        edges.append(edge)

    # 1. Explicit claims (confirmed / unclear)
    for claim in claims:
        node_id = claim.topic
        label = TOPIC_DISPLAY_NAMES.get(claim.topic, claim.topic.replace("_", " ").title())
        add_node(
            GraphNode(
                id=node_id,
                label=label,
                kind=_node_kind_for_topic(claim.topic, kb_by_id),
                state=claim.label,
                quote=claim.quote,
                implied_by=None,
            )
        )
        # Match KB items via alias on quote/text
        matched = kb.match_text(f"{claim.quote} {claim.text}")
        if not matched and claim.topic in kb_by_id:
            matched = [kb_by_id[claim.topic]]
        for item in matched:
            if item.topic in excluded_topics and item.topic not in confirmed_topics:
                continue
            active_kb_matches.append((item, claim.quote))
            if item.id != node_id:
                add_node(
                    GraphNode(
                        id=item.id,
                        label=item.label,
                        kind=item.kind,
                        state=claim.label,
                        quote=claim.quote,
                        implied_by=None,
                    )
                )

    # 2. Missing topics
    for item in missing:
        label = TOPIC_DISPLAY_NAMES.get(item.topic, item.topic.replace("_", " ").title())
        add_node(
            GraphNode(
                id=item.topic,
                label=label,
                kind=_node_kind_for_topic(item.topic, kb_by_id),
                state="missing",
                quote=None,
                implied_by=None,
            )
        )

    # 3. Excluded items appear in graph with state='excluded', never generating implied nodes
    for excl in excluded:
        label = TOPIC_DISPLAY_NAMES.get(excl.topic, excl.topic.replace("_", " ").title())
        if excl.topic in nodes_by_id and nodes_by_id[excl.topic].state in ("confirmed", "unclear"):
            excl_id = f"excl_{excl.topic}"
            add_node(
                GraphNode(
                    id=excl_id,
                    label=f"No {label}",
                    kind="constraint",
                    state="excluded",
                    quote=excl.quote,
                    implied_by=None,
                )
            )
        else:
            add_node(
                GraphNode(
                    id=excl.topic,
                    label=label,
                    kind=_node_kind_for_topic(excl.topic, kb_by_id),
                    state="excluded",
                    quote=excl.quote,
                    implied_by=None,
                )
            )

    # 4. Implied nodes from KB requires edges (traceable via implied_by to exact stating quote)
    visited_kb: set[str] = set()
    for kb_item, source_quote in active_kb_matches:
        if kb_item.topic in excluded_topics and kb_item.topic not in confirmed_topics:
            continue
        if kb_item.id in visited_kb:
            continue
        visited_kb.add(kb_item.id)
        for req_id in kb_item.requires:
            if req_id in excluded_topics and req_id not in confirmed_topics:
                continue
            req_item = kb_by_id.get(req_id)
            if not req_item:
                continue
            if req_item.topic in excluded_topics and req_item.topic not in confirmed_topics:
                continue
            if req_id not in nodes_by_id:
                add_node(
                    GraphNode(
                        id=req_id,
                        label=req_item.label,
                        kind=req_item.kind,
                        state="implied",
                        quote=None,
                        implied_by=source_quote,
                    )
                )
            add_edge(
                GraphEdge(
                    **{
                        "from": kb_item.id,
                        "to": req_id,
                        "relation": "requires",
                        "effect": _effect_for_pair(kb_item.id, req_id),
                        "level": "medium",
                        "why": f"{kb_item.label} typically requires {req_item.label.lower()}.",
                    }
                )
            )
        for aff in kb_item.affects:
            if aff.target in nodes_by_id:
                add_edge(
                    GraphEdge(
                        **{
                            "from": kb_item.id,
                            "to": aff.target,
                            "relation": "affects",
                            "effect": aff.effect,
                            "level": aff.level,
                            "why": aff.why,
                        }
                    )
                )

    # 5. Core topic dependency edges in causal order (skip any edge that introduces a cycle)
    ordered_topics = list(_CAUSAL_TOPIC_ORDER) + [t for t in DEPENDENCY_MAP if t not in _CAUSAL_TOPIC_ORDER]
    for src_topic in ordered_topics:
        targets = DEPENDENCY_MAP.get(src_topic, ())
        if not targets or src_topic not in nodes_by_id:
            continue
        src_node = nodes_by_id[src_topic]
        if src_node.state == "excluded":
            continue
        for dst_topic in targets:
            if dst_topic not in nodes_by_id:
                continue
            kb_item = kb_by_id.get(src_topic)
            kb_aff = next((a for a in (kb_item.affects if kb_item else []) if a.target == dst_topic), None)
            add_edge(
                GraphEdge(
                    **{
                        "from": src_topic,
                        "to": dst_topic,
                        "relation": "blocks" if src_node.state in ("missing", "unclear") else "affects",
                        "effect": kb_aff.effect if kb_aff else _effect_for_pair(src_topic, dst_topic),
                        "level": kb_aff.level if kb_aff else "medium",
                        "why": kb_aff.why if kb_aff else f"Clarifying {src_topic.replace('_', ' ')} shapes {dst_topic.replace('_', ' ')}.",
                    }
                )
            )

    return DependencyGraph(nodes=list(nodes_by_id.values()), edges=edges)
