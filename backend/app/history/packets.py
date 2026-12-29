"""Scope-change packets (A3), decision receipts (B1), and pasted chat transcript intake."""

from datetime import datetime, timezone
import re
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

from app.deps.graph import build_dependency_graph
from app.deps.impact import compute_change_impact
from app.history.diff import diff_snapshots
from app.history.keys import canonical_item_key
from app.history.models import HistoryMessage, Snapshot
from app.missing import detect_request_type
from app.models import Claim, TopicType
from app.topics import ALL_TOPICS

_ALL_TOPICS_SET = frozenset(ALL_TOPICS)
_WHATSAPP_LINE_RE = re.compile(
    r"^(?:\[?(\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?,?\s*\d{1,2}:\d{2}(?:\s*[APap][Mm])?)\]?\s*[-–]?\s*)?"
    r"([A-Za-z][A-Za-z0-9 _.-]{1,35}?):\s+(.+)$"
)
_MD_SPEAKER_RE = re.compile(r"^(?:\*\*)?([A-Za-z][A-Za-z0-9 _.-]{1,35}?)(?:\*\*)?:\s+(.+)$")


class ChangePacketRequest(BaseModel):
    """POST /history/change-packet request body."""

    before: Snapshot
    after: Snapshot
    proposed_cost: Optional[str] = Field(default=None, max_length=200)
    proposed_time: Optional[str] = Field(default=None, max_length=200)
    reviewer_decision: Literal["pending", "approved", "rejected"] = "pending"


class ChangePacketItem(BaseModel):
    """Single item in a scope-change packet with before/after provenance."""

    key: str
    topic: str
    change_type: str
    before_value: Optional[str] = None
    before_quote: Optional[str] = None
    before_source_message: Optional[str] = None
    after_value: Optional[str] = None
    after_quote: Optional[str] = None
    after_source_message: Optional[str] = None
    reason: str = ""
    impact_level: str = "low"
    dependent_topics: list[str] = Field(default_factory=list)


class ChangePacketResponse(BaseModel):
    """Compact source-backed change-order packet derived from v1 -> v2."""

    before_version: str
    after_version: str
    baseline_status: str
    baseline_mutated: bool = False
    proposed_cost: str = "not estimated"
    proposed_time: str = "not estimated"
    reviewer_decision: Literal["pending", "approved", "rejected"] = "pending"
    added: list[ChangePacketItem] = Field(default_factory=list)
    removed: list[ChangePacketItem] = Field(default_factory=list)
    changed: list[ChangePacketItem] = Field(default_factory=list)
    conflicting: list[ChangePacketItem] = Field(default_factory=list)
    dependent_deliverables: list[str] = Field(default_factory=list)
    exclusions: list[dict[str, str]] = Field(default_factory=list)
    blocking: list[str] = Field(default_factory=list)
    markdown: str


class DecisionReceiptItem(BaseModel):
    """Version-linked explicit resolution or decision receipt row."""

    key: str
    topic: str
    decision: str
    final_value: str
    final_label: str
    user_edited: bool = False
    original_quote: Optional[str] = None
    original_source_message: Optional[str] = None
    original_start: Optional[int] = None
    original_end: Optional[int] = None
    reply_quote: Optional[str] = None
    reply_source_message: Optional[str] = None
    reply_start: Optional[int] = None
    reply_end: Optional[int] = None
    decided_at: str


class HistoryReceiptRequest(BaseModel):
    """POST /history/receipt request body."""

    after: Snapshot
    before: Optional[Snapshot] = None
    resolutions: list[Any] = Field(default_factory=list)
    ledger_events: list[dict[str, Any]] = Field(default_factory=list)


class HistoryReceiptResponse(BaseModel):
    """Decision provenance receipt for selected version (never claims identity/legal signature)."""

    version_id: str
    version_number: int
    status: str
    generated_at: str
    provenance_notice: str = (
        "Decision audit record from version history; does not constitute verified identity or a legal e-signature."
    )
    receipts: list[DecisionReceiptItem] = Field(default_factory=list)
    markdown: str


class IntakeParseRequest(BaseModel):
    """POST /intake/parse request body for plain text, markdown, or pasted chat."""

    raw_text: str = Field(..., min_length=1, max_length=12000)
    filename: Optional[str] = Field(default=None, max_length=120)


class IntakeParsedMessage(BaseModel):
    """Single normalized client turn extracted from a pasted transcript."""

    id: str
    speaker: str
    timestamp: Optional[str] = None
    text: str


class IntakeParseResponse(BaseModel):
    """Stateless parsed intake result (retained is always False)."""

    filename: Optional[str] = None
    line_count: int
    message_count: int
    messages: list[IntakeParsedMessage] = Field(default_factory=list)
    combined_text: str
    retained: bool = False


def build_change_packet(payload: ChangePacketRequest) -> ChangePacketResponse:
    """Build deterministic scope-change packet between two Snapshots without mutating baselines."""
    before = payload.before
    after = payload.after
    diff = diff_snapshots(before, after)

    cost_str = (payload.proposed_cost or "").strip() or "not estimated"
    time_str = (payload.proposed_time or "").strip() or "not estimated"

    added: list[ChangePacketItem] = []
    removed: list[ChangePacketItem] = []
    changed: list[ChangePacketItem] = []
    conflicting: list[ChangePacketItem] = []
    dependent_deliverables: list[str] = []
    seen_dep: set[str] = set()

    # Compute dependency graph over `after` requirements to extract downstream dependent items
    claims: list[Claim] = []
    excluded_claims: list[Claim] = []
    exclusions_out: list[dict[str, str]] = []
    for idx, req in enumerate(after.requirements, start=1):
        t_low = req.topic.strip().lower()
        if t_low not in _ALL_TOPICS_SET or req.label == "missing":
            continue
        topic_typed: TopicType = t_low  # type: ignore[assignment]
        q_str = req.quote or req.value or req.text or topic_typed
        c_obj = Claim(
            id=f"c{idx}",
            topic=topic_typed,
            label=req.label,
            text=req.text or req.value or q_str,
            quote=q_str,
            start=req.start or 0,
            end=max((req.end or len(q_str)), (req.start or 0) + 1),
            reason="Snapshot requirement",
            confidence=1.0,
        )
        if req.label == "excluded":
            excluded_claims.append(c_obj)
            exclusions_out.append({"topic": req.topic, "text": c_obj.text, "quote": c_obj.quote})
        else:
            claims.append(c_obj)

    combined = "\n".join(m.text for m in after.messages) or " ".join(c.quote for c in claims)
    req_type = detect_request_type(combined, claims)
    graph = build_dependency_graph(req_type, claims, excluded_claims, [])

    req_dicts = [r.model_dump() for r in after.requirements]
    for entry in diff.entries:
        if entry.change_type == "unchanged":
            continue
        dep_topics = list(entry.impact.affects)
        affects_items, _ = compute_change_impact(
            req_dicts,
            {
                "topic": entry.topic,
                "from": entry.before.value if entry.before else "",
                "to": entry.after.value if entry.after else "",
            },
        )
        for aff in affects_items:
            if aff.topic not in dep_topics:
                dep_topics.append(aff.topic)
        for edge in graph.edges:
            if edge.from_node == entry.topic and edge.to not in dep_topics:
                dep_topics.append(edge.to)

        for dt in dep_topics:
            if dt not in seen_dep:
                seen_dep.add(dt)
                dependent_deliverables.append(dt)

        item = ChangePacketItem(
            key=entry.key,
            topic=entry.topic,
            change_type=entry.change_type,
            before_value=entry.before.value if entry.before else None,
            before_quote=entry.before.quote if entry.before else None,
            before_source_message=entry.before.source_message if entry.before else None,
            after_value=entry.after.value if entry.after else None,
            after_quote=entry.after.quote if entry.after else None,
            after_source_message=entry.after.source_message if entry.after else None,
            reason=entry.reason,
            impact_level=entry.impact.level,
            dependent_topics=dep_topics,
        )
        if entry.change_type == "added":
            added.append(item)
        elif entry.change_type == "removed":
            removed.append(item)
        elif entry.change_type == "conflicting":
            conflicting.append(item)
        else:
            changed.append(item)

    md_lines = [
        f"# Scope Change Packet ({before.version_id} -> {after.version_id})",
        f"- **Baseline status**: {before.status}",
        f"- **Reviewer decision**: {payload.reviewer_decision}",
        f"- **Proposed cost delta**: {cost_str}",
        f"- **Proposed timeline delta**: {time_str}",
        "",
    ]
    for section_title, bucket in (
        ("Added", added),
        ("Removed", removed),
        ("Changed", changed),
        ("Conflicting (Requires Resolution)", conflicting),
    ):
        if bucket:
            md_lines.append(f"## {section_title}")
            for row in bucket:
                b_q = f'"{row.before_quote}"' if row.before_quote else (row.before_value or "—")
                a_q = f'"{row.after_quote}"' if row.after_quote else (row.after_value or "—")
                md_lines.append(f"- **{row.topic}** (`{row.key}`): {b_q} -> {a_q} — {row.reason}")
            md_lines.append("")
    if dependent_deliverables:
        md_lines.append("## Affected Dependencies")
        md_lines.append(", ".join(dependent_deliverables))
        md_lines.append("")
    if exclusions_out:
        md_lines.append("## Exclusions Preserved")
        for ex in exclusions_out:
            md_lines.append(f"- {ex['topic']}: \"{ex['quote']}\"")

    return ChangePacketResponse(
        before_version=before.version_id,
        after_version=after.version_id,
        baseline_status=before.status,
        baseline_mutated=False,
        proposed_cost=cost_str,
        proposed_time=time_str,
        reviewer_decision=payload.reviewer_decision,
        added=added,
        removed=removed,
        changed=changed,
        conflicting=conflicting,
        dependent_deliverables=dependent_deliverables,
        exclusions=exclusions_out,
        blocking=list(diff.blocking),
        markdown="\n".join(md_lines).strip(),
    )


def build_decision_receipts(
    after: Snapshot,
    before: Optional[Snapshot] = None,
    resolutions: Optional[list[Any]] = None,
    ledger_events: Optional[list[dict[str, Any]]] = None,
) -> HistoryReceiptResponse:
    """Build selected-version decision receipts preserving source provenance and edit labels."""
    stamp = after.approved_at or after.created_at or datetime.now(timezone.utc).isoformat()
    req_by_key: dict[str, Any] = {}
    for req in after.requirements:
        k = req.key.strip() if req.key and req.key.strip() else canonical_item_key(req.topic, req.value, req.quote or "", req.text)
        req_by_key[k] = req

    before_by_key: dict[str, Any] = {}
    before_all_by_key: dict[str, list[Any]] = {}
    if before is not None:
        for req in before.requirements:
            k = req.key.strip() if req.key and req.key.strip() else canonical_item_key(req.topic, req.value, req.quote or "", req.text)
            # Keep earliest entry by default so a conflicting duplicate in `before`
            # never overwrites the original baseline evidence (R3-RESIDUAL-01).
            before_by_key.setdefault(k, req)
            before_all_by_key.setdefault(k, []).append(req)

    # Collect explicit resolutions from snapshot + request payload
    combined_resolutions: list[tuple[str, str, str, bool]] = []
    seen_res_keys: set[str] = set()
    for res in list(after.resolutions or []) + list(resolutions or []):
        r_key = str(getattr(res, "key", None) or (res.get("key") if isinstance(res, dict) else "") or "").strip()
        r_choice = str(getattr(res, "choice", None) or (res.get("choice") if isinstance(res, dict) else "") or "use_new").strip()
        r_val = str(getattr(res, "value", None) or (res.get("value") if isinstance(res, dict) else "") or "").strip()
        if not r_key:
            continue
        req_match = req_by_key.get(r_key)
        is_ed = bool(req_match.user_edited) if req_match else (r_choice == "custom")
        combined_resolutions.append((r_key, r_choice, r_val, is_ed))
        seen_res_keys.add(r_key)

    # Infer conflict decisions recorded in ledger_events (when frontend stored choice in Ledger)
    for ev in ledger_events or []:
        if not isinstance(ev, dict):
            continue
        if ev.get("type") not in ("conflict_resolved", "scope_change_accepted", "scope_change_rejected"):
            continue
        ev_topic = str(ev.get("topic") or "").strip().lower()
        if not ev_topic or ev_topic in seen_res_keys:
            continue
        ev_val = str(ev.get("new_value") or ev.get("quote") or "")
        choice_name = (
            "use_new"
            if ev.get("type") == "conflict_resolved"
            else ("use_new" if ev.get("type") == "scope_change_accepted" else "rejected")
        )
        combined_resolutions.append((ev_topic, choice_name, ev_val, False))
        seen_res_keys.add(ev_topic)

    # Also infer resolved/revised decisions from before -> after diff when explicit resolutions array is omitted
    if before is not None and not combined_resolutions:
        diff = diff_snapshots(before, after)
        for entry in diff.entries:
            if entry.change_type in ("conflicting", "modified", "status_changed"):
                after_val = entry.after.value if entry.after else ""
                req_match = req_by_key.get(entry.key)
                b_match = before_by_key.get(entry.key)
                inferred_choice = "use_new"
                if (
                    req_match
                    and b_match
                    and (req_match.value or req_match.quote) == (b_match.value or b_match.quote)
                ):
                    inferred_choice = "keep_old"
                is_ed = bool(req_match.user_edited) if req_match else False
                if is_ed:
                    inferred_choice = "custom"
                combined_resolutions.append((entry.key, inferred_choice, after_val, is_ed))
                seen_res_keys.add(entry.key)

    receipts: list[DecisionReceiptItem] = []
    for r_key, choice, val_str, is_edited in combined_resolutions:
        req = req_by_key.get(r_key)
        b_req = before_by_key.get(r_key)
        topic = (req.topic if req else (b_req.topic if b_req else r_key.split(":", 1)[0]))

        orig_quote = None
        orig_msg = None
        orig_s = None
        orig_e = None
        reply_quote = None
        reply_msg = None
        reply_s = None
        reply_e = None

        if choice == "keep_old":
            if req and not req.user_edited:
                orig_quote = req.quote
                orig_msg = req.source_message
                orig_s = req.start
                orig_e = req.end
            elif b_req:
                orig_quote = b_req.quote
                orig_msg = b_req.source_message
                orig_s = b_req.start
                orig_e = b_req.end
        elif choice == "use_new":
            orig_candidate = b_req
            if req and not req.user_edited and req.quote:
                selected_norm = (req.quote or req.value or "").strip().lower()
                distinct = [
                    r for r in before_all_by_key.get(r_key, [])
                    if (r.quote or r.value or "").strip().lower() != selected_norm
                ]
                if distinct:
                    orig_candidate = distinct[0]
            if orig_candidate:
                orig_quote = orig_candidate.quote
                orig_msg = orig_candidate.source_message
                orig_s = orig_candidate.start
                orig_e = orig_candidate.end
            if req and not req.user_edited:
                reply_quote = req.quote
                reply_msg = req.source_message
                reply_s = req.start
                reply_e = req.end
        else:  # custom edit: preserve original if known, NEVER attach quote to final edited value
            if b_req:
                orig_quote = b_req.quote
                orig_msg = b_req.source_message
                orig_s = b_req.start
                orig_e = b_req.end

        receipts.append(
            DecisionReceiptItem(
                key=r_key,
                topic=topic,
                decision=choice,
                final_value=(req.value or req.text or val_str) if req else val_str,
                final_label=req.label if req else "confirmed",
                user_edited=is_edited,
                original_quote=orig_quote,
                original_source_message=orig_msg,
                original_start=orig_s,
                original_end=orig_e,
                reply_quote=reply_quote,
                reply_source_message=reply_msg,
                reply_start=reply_s,
                reply_end=reply_e,
                decided_at=stamp,
            )
        )

    md_lines = [
        f"# Decision Receipt ({after.version_id} • {after.status})",
        f"- **Timestamp**: {stamp}",
        "- *Workflow decision record from version history; does not constitute verified identity or a legal signature.*",
        "",
    ]
    if not receipts:
        md_lines.append("No conflict resolutions recorded for this snapshot.")
    for rec in receipts:
        source_tag = (
            "user-edited (no source quote)"
            if rec.user_edited
            else f'quote="{rec.original_quote or rec.reply_quote or "n/a"}" ({rec.original_source_message or rec.reply_source_message or "n/a"})'
        )
        md_lines.append(
            f"- **{rec.topic}** (`{rec.decision}`): final=`{rec.final_value}` [{rec.final_label}] — {source_tag}"
        )

    return HistoryReceiptResponse(
        version_id=after.version_id,
        version_number=after.number,
        status=after.status,
        generated_at=stamp,
        receipts=receipts,
        markdown="\n".join(md_lines),
    )


def parse_chat_intake(payload: IntakeParseRequest) -> IntakeParseResponse:
    """Split pasted plain-text, markdown, or WhatsApp-style chat transcripts into turns."""
    lines = [ln.strip() for ln in payload.raw_text.splitlines() if ln.strip()]
    parsed: list[IntakeParsedMessage] = []
    idx = 1

    for line in lines:
        ts: Optional[str] = None
        speaker = "Client"
        body = line

        m_wa = _WHATSAPP_LINE_RE.match(line)
        if m_wa:
            ts = m_wa.group(1)
            speaker = m_wa.group(2).strip()
            body = m_wa.group(3).strip()
        else:
            m_md = _MD_SPEAKER_RE.match(line)
            if m_md and not re.match(r"^(?:clarification|note|http|https)$", m_md.group(1).strip(), re.IGNORECASE):
                speaker = m_md.group(1).strip()
                body = m_md.group(2).strip()

        if body:
            parsed.append(IntakeParsedMessage(id=f"m{idx}", speaker=speaker, timestamp=ts, text=body))
            idx += 1

    combined = "\n".join(msg.text for msg in parsed) if parsed else payload.raw_text.strip()
    return IntakeParseResponse(
        filename=payload.filename,
        line_count=len(lines),
        message_count=len(parsed),
        messages=parsed,
        combined_text=combined,
        retained=False,
    )
