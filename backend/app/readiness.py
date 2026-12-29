"""Canonical readiness checklist and blocker derivation (A2)."""

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field

ReadinessStage = Literal[
    "needs_clarification",
    "ready_to_discuss",
    "ready_for_internal_review",
    "approved_snapshot",
]
ReadinessItemStatus = Literal["blocked", "pending", "ready"]
ReadinessItemKind = Literal[
    "unresolved_conflict",
    "missing_essential",
    "open_high_priority_question",
    "unreviewed_change",
    "unclear_requirement",
    "approval_status",
]


class ReadinessItem(BaseModel):
    """Single canonical readiness check row linked to evidence or blocker."""

    id: str
    kind: ReadinessItemKind
    status: ReadinessItemStatus
    title: str
    reason: str
    linked_topic: Optional[str] = None
    linked_key: Optional[str] = None
    quote: Optional[str] = None
    next_action: str


class ReadinessSummary(BaseModel):
    """Canonical readiness report derived strictly from verified state (no fake scores)."""

    stage: ReadinessStage
    can_quote: bool
    can_approve: bool
    blocker_count: int = 0
    items: list[ReadinessItem] = Field(default_factory=list)
    blockers: list[ReadinessItem] = Field(default_factory=list)
    summary: str
    unknowns_note: str = "Unstated scope remains unknown; no legal or commercial readiness is claimed."


def _get(obj: Any, attr: str, default: Any = None) -> Any:
    if isinstance(obj, dict):
        return obj.get(attr, default)
    return getattr(obj, attr, default)


def compute_readiness(
    *,
    claims: list[Any] = (),
    excluded: list[Any] = (),
    missing: list[Any] = (),
    questions: list[Any] = (),
    changes: list[Any] = (),
    snapshot_status: Literal["draft", "approved"] = "draft",
    blocking_keys: list[str] = (),
    requirements: list[Any] = (),
    diff_entries: list[Any] = (),
    requirement_coverage: list[Any] = (),
    allow_override: bool = False,
) -> ReadinessSummary:
    """Derive deterministic readiness checklist and blockers without fabricating confidence scores."""
    items: list[ReadinessItem] = []
    seen_ids: set[str] = set()

    def _add(item: ReadinessItem) -> None:
        if item.id in seen_ids:
            return
        seen_ids.add(item.id)
        items.append(item)

    # 1. Unresolved contradictions / version conflicts (always block approval & quoting)
    blocking_set = {str(k).strip() for k in (blocking_keys or []) if str(k).strip()}
    for entry in diff_entries or []:
        e_key = str(_get(entry, "key", "") or "")
        e_topic = str(_get(entry, "topic", "") or "")
        needs_res = bool(_get(entry, "needs_resolution", False))
        c_type = str(_get(entry, "change_type", "") or "")
        if c_type == "conflicting" and (needs_res or e_key in blocking_set):
            blocking_set.discard(e_key)
            reason = str(_get(entry, "reason", "") or f"Conflicting values for {e_topic or e_key}.")
            after_p = _get(entry, "after")
            q_txt = _get(after_p, "quote") if after_p is not None else None
            _add(
                ReadinessItem(
                    id=f"conflict:{e_key or e_topic}",
                    kind="unresolved_conflict",
                    status="blocked",
                    title=f"Unresolved conflict: {(e_topic or e_key).replace('_', ' ')}",
                    reason=reason,
                    linked_topic=e_topic or None,
                    linked_key=e_key or None,
                    quote=q_txt,
                    next_action="Resolve conflict via Keep Earlier, Use Newer, or Custom Decision.",
                )
            )

    for bkey in sorted(blocking_set):
        topic_guess = bkey.split(":", 1)[0]
        _add(
            ReadinessItem(
                id=f"conflict:{bkey}",
                kind="unresolved_conflict",
                status="blocked",
                title=f"Unresolved conflict: {topic_guess.replace('_', ' ')}",
                reason=f"Conflicting client statements remain unresolved for '{bkey}'.",
                linked_topic=topic_guess,
                linked_key=bkey,
                quote=None,
                next_action="Resolve conflict via Keep Earlier, Use Newer, or Custom Decision.",
            )
        )

    for ch in changes or []:
        c_type = str(_get(ch, "type", "") or "")
        c_res = _get(ch, "resolution")
        c_topic = str(_get(ch, "topic", "") or "")
        if c_type == "contradiction" and not c_res:
            new_obj = _get(ch, "new")
            q_txt = _get(new_obj, "quote") if new_obj is not None else None
            _add(
                ReadinessItem(
                    id=f"contradiction:{c_topic}",
                    kind="unresolved_conflict",
                    status="blocked",
                    title=f"Unresolved contradiction: {c_topic.replace('_', ' ')}",
                    reason=f"Earlier scope conflicts with follow-up statement on {c_topic.replace('_', ' ')}.",
                    linked_topic=c_topic,
                    linked_key=c_topic,
                    quote=q_txt,
                    next_action=f"Confirm final decision for {c_topic.replace('_', ' ')} before approval.",
                )
            )

    # 2. Missing essential items
    essential_missing_topics = {"deliverable", "goal", "deadline", "budget"}
    for m in missing or []:
        m_topic = str(_get(m, "topic", "") or "")
        m_imp = str(_get(m, "importance", "") or "")
        m_reason = str(_get(m, "reason", "") or f"No verified client statement for {m_topic}.")
        if m_imp == "high" or m_topic in essential_missing_topics:
            _add(
                ReadinessItem(
                    id=f"missing:{m_topic}",
                    kind="missing_essential",
                    status="blocked",
                    title=f"Missing essential: {m_topic.replace('_', ' ')}",
                    reason=m_reason,
                    linked_topic=m_topic,
                    linked_key=m_topic,
                    quote=None,
                    next_action=f"Ask client to confirm {m_topic.replace('_', ' ')}.",
                )
            )

    # 0. Index coverage statuses so optional items don't become fake blockers
    # and suppressed questions never inflate partial/missing essential items to complete.
    cov_status_by_topic: dict[str, str] = {}
    for cov in requirement_coverage or []:
        c_t = str(_get(cov, "topic", "") or "").lower()
        c_s = str(_get(cov, "status", "") or "").lower()
        if c_t and c_s:
            cov_status_by_topic[c_t] = c_s

    for cov in requirement_coverage or []:
        c_t = str(_get(cov, "topic", "") or "")
        c_s = str(_get(cov, "status", "") or "")
        m_details = list(_get(cov, "missing_details", []) or [])
        t_q = str(_get(cov, "targeted_question", "") or "")
        if c_s == "partially_covered" and c_t in ("deliverable", "goal", "payments", "budget", "definition_of_done"):
            _add(
                ReadinessItem(
                    id=f"partial:{c_t}",
                    kind="unclear_requirement",
                    status="pending",
                    title=f"Partial details needed: {c_t.replace('_', ' ')}",
                    reason=f"Core {c_t.replace('_', ' ')} mentioned, missing: {', '.join(m_details) or 'details'}.",
                    linked_topic=c_t,
                    linked_key=c_t,
                    quote=None,
                    next_action=t_q or f"Confirm missing detail for {c_t.replace('_', ' ')}.",
                )
            )

    # 3. Open high-priority / high-impact questions
    active_conflict_topics = {
        str(it.linked_topic or "").lower()
        for it in items
        if it.kind == "unresolved_conflict" and it.linked_topic
    }
    confirmed_claim_topics = {
        str(_get(c, "topic", "") or "").lower()
        for c in (claims or [])
        if str(_get(c, "label", "") or "") == "confirmed"
    }
    for q in questions or []:
        q_topic = str(_get(q, "topic", "") or "")
        q_text = str(_get(q, "text", "") or "")
        q_why = str(_get(q, "why", "") or "Clarification needed to unblock scope.")
        # Skip stale conflict questions when the topic is already resolved and confirmed
        if (
            "conflicting statements" in q_text.lower()
            and q_topic.lower() not in active_conflict_topics
            and q_topic.lower() in confirmed_claim_topics
        ):
            continue
        req_flag = _get(q, "required_for_readiness", True)
        if req_flag is False or cov_status_by_topic.get(q_topic.lower()) == "optional":
            continue
        blocks = list(_get(q, "blocks", []) or [])
        impact = _get(q, "impact") or {}
        imp_levels = set(impact.values()) if isinstance(impact, dict) else set()
        if "high" in imp_levels or blocks or q_topic in essential_missing_topics:
            _add(
                ReadinessItem(
                    id=f"question:{q_topic}",
                    kind="open_high_priority_question",
                    status="blocked",
                    title=f"High-priority question: {q_topic.replace('_', ' ')}",
                    reason=q_why,
                    linked_topic=q_topic,
                    linked_key=q_topic,
                    quote=None,
                    next_action=q_text or f"Clarify {q_topic.replace('_', ' ')} with client.",
                )
            )

    # 4. Unclear requirements & unreviewed manual edits
    unclear_topics: set[str] = set()
    confirmed_topics: set[str] = set()
    for c in claims or []:
        c_topic = str(_get(c, "topic", "") or "")
        c_label = str(_get(c, "label", "") or "")
        c_quote = _get(c, "quote")
        if c_label == "confirmed":
            confirmed_topics.add(c_topic)
        elif c_label == "unclear":
            if cov_status_by_topic.get(c_topic.lower()) == "optional":
                continue
            unclear_topics.add(c_topic)
            _add(
                ReadinessItem(
                    id=f"unclear:{c_topic}:{len(seen_ids)}",
                    kind="unclear_requirement",
                    status="pending",
                    title=f"Unclear requirement: {c_topic.replace('_', ' ')}",
                    reason=f"Wording is hedged or subjective ({c_quote or 'requires confirmation'}).",
                    linked_topic=c_topic,
                    linked_key=c_topic,
                    quote=c_quote,
                    next_action=f"Get concrete written confirmation for {c_topic.replace('_', ' ')}.",
                )
            )

    for req in requirements or []:
        r_topic = str(_get(req, "topic", "") or "")
        r_key = str(_get(req, "key", "") or r_topic)
        r_label = str(_get(req, "label", "") or "")
        r_quote = _get(req, "quote")
        r_edited = bool(_get(req, "user_edited", False))
        if r_label == "confirmed":
            confirmed_topics.add(r_topic)
        elif r_label == "unclear":
            unclear_topics.add(r_topic)
            _add(
                ReadinessItem(
                    id=f"unclear:{r_key}",
                    kind="unclear_requirement",
                    status="pending",
                    title=f"Unclear requirement: {r_topic.replace('_', ' ')}",
                    reason="Requirement remains hedged or incomplete.",
                    linked_topic=r_topic,
                    linked_key=r_key,
                    quote=r_quote,
                    next_action=f"Clarify {r_topic.replace('_', ' ')} before locking scope.",
                )
            )
        if r_edited and snapshot_status != "approved":
            _add(
                ReadinessItem(
                    id=f"edited:{r_key}",
                    kind="unreviewed_change",
                    status="pending",
                    title=f"Unapproved manual edit: {r_topic.replace('_', ' ')}",
                    reason="Owner edited value manually; awaiting client/internal snapshot approval.",
                    linked_topic=r_topic,
                    linked_key=r_key,
                    quote=None,
                    next_action="Review edited field and approve snapshot.",
                )
            )

    # 5. Approval state item (enforces blockers consistently unless explicit override with 0 conflicts)
    conflict_blockers = [i for i in items if i.kind == "unresolved_conflict"]
    hard_blockers = [i for i in items if i.status == "blocked"]

    has_conflicts = bool(conflict_blockers)
    has_missing_core_deliverable = any(
        i.kind == "missing_essential" and i.linked_topic == "deliverable"
        for i in items
    )

    if snapshot_status == "approved" and not has_conflicts and (not hard_blockers or allow_override):
        stage: ReadinessStage = "approved_snapshot"
        can_approve = True
        can_quote = not any(i.kind == "missing_essential" for i in items)
        approval_status: ReadinessItemStatus = "ready"
        approval_reason = (
            "Snapshot approved with explicit blocker override."
            if hard_blockers and allow_override
            else "Snapshot approved with zero unresolved blockers."
        )
        approval_next = "Export client-safe brief or share link."
    elif has_conflicts or has_missing_core_deliverable:
        stage = "needs_clarification"
        can_approve = False
        can_quote = False
        approval_status = "blocked"
        approval_reason = (
            "Blocked by unresolved scope conflict."
            if has_conflicts
            else "Missing confirmed core deliverable."
        )
        approval_next = "Resolve blockers listed above before approval or quoting."
    elif hard_blockers:
        stage = "ready_to_discuss"
        can_approve = False
        can_quote = False
        approval_status = "blocked"
        approval_reason = (
            f"Approval blocked by {len(hard_blockers)} open blocker(s); resolve or clarify before approving."
        )
        approval_next = "Send ranked clarification questions to client before approving or quoting."
    else:
        stage = "ready_for_internal_review"
        can_approve = True
        can_quote = True
        approval_status = "ready"
        approval_reason = "No unresolved conflicts or essential blockers remain."
        approval_next = "Approve snapshot to lock baseline."

    _add(
        ReadinessItem(
            id="approval:snapshot",
            kind="approval_status",
            status=approval_status,
            title=f"Snapshot status: {stage.replace('_', ' ')}",
            reason=approval_reason,
            linked_topic=None,
            linked_key=None,
            quote=None,
            next_action=approval_next,
        )
    )

    blockers = [i for i in items if i.status == "blocked"]
    confirmed_exclusions = len(excluded or [])
    summary_text = (
        f"Stage: {stage.replace('_', ' ')} — "
        f"{len(blockers)} blocker(s), {len(confirmed_topics)} confirmed topic(s), "
        f"{confirmed_exclusions} exclusion(s)."
    )

    return ReadinessSummary(
        stage=stage,
        can_quote=can_quote,
        can_approve=can_approve,
        blocker_count=len(blockers),
        items=items,
        blockers=blockers,
        summary=summary_text,
    )
