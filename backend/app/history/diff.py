"""Snapshot diff engine and resolution applier."""

import re
from typing import Optional

from app.brief import build_brief
from app.deps.impact import compute_change_impact
from app.history.conflict_rules import detect_cross_topic_conflict, extract_removal_cues, match_removal_cue
from app.history.keys import canonical_item_key, normalise_value
from app.history.models import (
    BriefChange,
    DiffEntry,
    DiffImpact,
    DiffParty,
    DiffSummary,
    HistoryApplyResponse,
    HistoryDiffResponse,
    Requirement,
    ResolutionItem,
    Snapshot,
)
from app.missing import detect_request_type
from app.models import Claim, TopicType
from app.topics import ALL_TOPICS

_ALL_TOPICS_SET = frozenset(ALL_TOPICS)


def _ensure_key(req: Requirement) -> str:
    if req.key and req.key.strip():
        return req.key.strip()
    return canonical_item_key(req.topic, req.value, req.quote or "", req.text)


def _to_party(req: Requirement) -> DiffParty:
    return DiffParty(
        label=req.label,
        value=req.value or req.quote or req.text,
        quote=req.quote,
        source_message=req.source_message,
        start=req.start,
        end=req.end,
    )


def _budgets_equivalent(norm_a: str, norm_b: str) -> bool:
    """Return True if budgets have matching amount and compatible currency."""
    if norm_a == norm_b:
        return True
    cur_a, _, amt_a = norm_a.partition(":") if ":" in norm_a else ("", ":", norm_a)
    cur_b, _, amt_b = norm_b.partition(":") if ":" in norm_b else ("", ":", norm_b)
    if amt_a != amt_b:
        return False
    return not cur_a or not cur_b or cur_a == cur_b


def _impact_for(topic: str, before_val: str, after_val: str) -> DiffImpact:
    affects, explanation = compute_change_impact([], {"topic": topic, "from": before_val, "to": after_val})
    lvl = "low"
    rank = {"low": 1, "medium": 2, "high": 3}
    for aff in affects:
        if rank[aff.level] > rank[lvl]:
            lvl = aff.level
    return DiffImpact(
        affects=[a.topic for a in affects],
        level=lvl,  # type: ignore[arg-type]
        explanation=explanation,
    )


def diff_snapshots(before: Snapshot, after: Snapshot) -> HistoryDiffResponse:
    """Compare before and after snapshots across all 6 change types with full evidence."""
    before_by_key: dict[str, Requirement] = {}
    for req in before.requirements:
        k = _ensure_key(req)
        before_by_key[k] = req

    after_by_key: dict[str, Requirement] = {}
    for req in after.requirements:
        k = _ensure_key(req)
        after_by_key[k] = req

    before_msg_map = {m.id: m.text for m in before.messages}
    newer_messages = [
        m
        for m in after.messages
        if m.id not in before_msg_map or before_msg_map[m.id] != m.text
    ] or after.messages[-1:]
    removal_cues = extract_removal_cues(newer_messages)

    all_keys = list(dict.fromkeys(list(before_by_key.keys()) + list(after_by_key.keys())))
    entries: list[DiffEntry] = []
    summary = DiffSummary()
    blocking: list[str] = []

    resolved_keys = {r.key for r in after.resolutions}

    for key in all_keys:
        b_req = before_by_key.get(key)
        a_req = after_by_key.get(key)

        if b_req is None and a_req is not None:
            prior_excluded = [
                r for r in before.requirements
                if r.topic == a_req.topic and r.label == "excluded"
            ]
            if prior_excluded and a_req.label == "confirmed":
                summary.conflicting += 1
                blocking.append(key)
                entries.append(
                    DiffEntry(
                        key=key,
                        topic=a_req.topic,
                        change_type="conflicting",
                        before=_to_party(prior_excluded[0]),
                        after=_to_party(a_req),
                        needs_resolution=True,
                        reason=f"Previously excluded {a_req.topic.replace('_', ' ')} is now confirmed.",
                        impact=_impact_for(a_req.topic, prior_excluded[0].value or "", a_req.value or a_req.quote or ""),
                    )
                )
                continue
            summary.added += 1
            entries.append(
                DiffEntry(
                    key=key,
                    topic=a_req.topic,
                    change_type="added",
                    before=None,
                    after=_to_party(a_req),
                    needs_resolution=False,
                    reason=f"Added {a_req.topic.replace('_', ' ')} ({a_req.label}).",
                    impact=_impact_for(a_req.topic, "", a_req.value or a_req.quote or ""),
                )
            )
            continue

        if b_req is not None and a_req is None:
            cue = match_removal_cue(b_req, removal_cues)
            if cue is not None:
                cue_quote, msg_id, cue_start, cue_end = cue
                summary.removed += 1
                entries.append(
                    DiffEntry(
                        key=key,
                        topic=b_req.topic,
                        change_type="removed",
                        before=_to_party(b_req),
                        after=DiffParty(
                            label="excluded",
                            value=cue_quote,
                            quote=cue_quote,
                            source_message=msg_id,
                            start=cue_start,
                            end=cue_end,
                        ),
                        needs_resolution=False,
                        reason=f"Explicitly removed via '{cue_quote}'.",
                        impact=_impact_for(b_req.topic, b_req.value or b_req.quote or "", ""),
                    )
                )
            else:
                summary.unchanged += 1
                entries.append(
                    DiffEntry(
                        key=key,
                        topic=b_req.topic,
                        change_type="unchanged",
                        before=_to_party(b_req),
                        after=_to_party(b_req),
                        needs_resolution=False,
                        reason="Preserved from earlier version.",
                        impact=DiffImpact(affects=[], level="low", explanation="No change detected."),
                    )
                )
            continue

        assert b_req is not None and a_req is not None
        b_norm = normalise_value(b_req.topic, b_req.quote or b_req.value or b_req.text)
        a_norm = normalise_value(a_req.topic, a_req.quote or a_req.value or a_req.text)

        cross_reason = detect_cross_topic_conflict(b_req, a_req)
        if cross_reason:
            needs_res = key not in resolved_keys
            summary.conflicting += 1
            if needs_res:
                blocking.append(key)
            entries.append(
                DiffEntry(
                    key=key,
                    topic=a_req.topic,
                    change_type="conflicting",
                    before=_to_party(b_req),
                    after=_to_party(a_req),
                    needs_resolution=needs_res,
                    reason=cross_reason,
                    impact=_impact_for(a_req.topic, b_req.value, a_req.value),
                )
            )
            continue

        # Hedged/unclear change is status_changed, never treated as confirmed conflict
        if b_req.label != a_req.label:
            if (b_req.label == "excluded" and a_req.label == "confirmed") or (
                b_req.label == "confirmed" and a_req.label == "excluded"
            ):
                needs_res = key not in resolved_keys
                summary.conflicting += 1
                if needs_res:
                    blocking.append(key)
                entries.append(
                    DiffEntry(
                        key=key,
                        topic=a_req.topic,
                        change_type="conflicting",
                        before=_to_party(b_req),
                        after=_to_party(a_req),
                        needs_resolution=needs_res,
                        reason=f"{a_req.topic.replace('_', ' ').title()} reversed between {b_req.label} and {a_req.label}.",
                        impact=_impact_for(a_req.topic, b_req.value, a_req.value),
                    )
                )
            else:
                summary.status_changed += 1
                entries.append(
                    DiffEntry(
                        key=key,
                        topic=a_req.topic,
                        change_type="status_changed",
                        before=_to_party(b_req),
                        after=_to_party(a_req),
                        needs_resolution=False,
                        reason=f"Status changed from {b_req.label} to {a_req.label}.",
                        impact=_impact_for(a_req.topic, b_req.value, a_req.value),
                    )
                )
            continue

        values_differ = (
            not _budgets_equivalent(b_norm, a_norm)
            if a_req.topic == "budget"
            else (b_norm != a_norm)
        )
        if values_differ:
            came_from_different_msg = (
                bool(b_req.source_message)
                and bool(a_req.source_message)
                and b_req.source_message != a_req.source_message
            ) or any(m.id != "m1" for m in after.messages)
            if b_req.label == "confirmed" and a_req.label == "confirmed" and came_from_different_msg:
                needs_res = key not in resolved_keys
                summary.conflicting += 1
                if needs_res:
                    blocking.append(key)
                entries.append(
                    DiffEntry(
                        key=key,
                        topic=a_req.topic,
                        change_type="conflicting",
                        before=_to_party(b_req),
                        after=_to_party(a_req),
                        needs_resolution=needs_res,
                        reason=f"Confirmed value changed from '{b_req.quote or b_req.value}' to '{a_req.quote or a_req.value}'.",
                        impact=_impact_for(a_req.topic, b_req.value, a_req.value),
                    )
                )
            else:
                summary.modified += 1
                entries.append(
                    DiffEntry(
                        key=key,
                        topic=a_req.topic,
                        change_type="modified",
                        before=_to_party(b_req),
                        after=_to_party(a_req),
                        needs_resolution=False,
                        reason=f"Updated {a_req.topic.replace('_', ' ')} wording.",
                        impact=_impact_for(a_req.topic, b_req.value, a_req.value),
                    )
                )
            continue

        summary.unchanged += 1
        entries.append(
            DiffEntry(
                key=key,
                topic=a_req.topic,
                change_type="unchanged",
                before=_to_party(b_req),
                after=_to_party(a_req),
                needs_resolution=False,
                reason="Unchanged across versions.",
                impact=DiffImpact(affects=[], level="low", explanation="No change detected."),
            )
        )

    # Field-level brief comparison
    brief_changes: list[BriefChange] = []
    before_fields = {
        str(f.get("name")): str(f.get("value", "To be confirmed"))
        for f in (before.brief.get("fields", []) if isinstance(before.brief, dict) else [])
        if isinstance(f, dict) and f.get("name")
    }
    after_fields = {
        str(f.get("name")): str(f.get("value", "To be confirmed"))
        for f in (after.brief.get("fields", []) if isinstance(after.brief, dict) else [])
        if isinstance(f, dict) and f.get("name")
    }
    for field_name in list(dict.fromkeys(list(before_fields.keys()) + list(after_fields.keys()))):
        bv = before_fields.get(field_name, "To be confirmed")
        av = after_fields.get(field_name, "To be confirmed")
        if bv != av:
            brief_changes.append(BriefChange(field=field_name, before=bv, after=av))

    from app.readiness import compute_readiness

    readiness_obj = compute_readiness(
        snapshot_status=after.status,
        blocking_keys=blocking,
        requirements=after.requirements,
        diff_entries=entries,
    ).model_dump()

    return HistoryDiffResponse(
        summary=summary,
        entries=entries,
        brief_changes=brief_changes,
        blocking=blocking,
        readiness=readiness_obj,
    )


def _label_from_quote(quote: str, chosen_val: str) -> str:
    from app.rules import has_hedge, has_negation

    low = (quote or chosen_val).strip().lower()
    if low.startswith(("no ", "without ", "skip ")) or has_negation(quote or chosen_val):
        return "excluded"
    if has_hedge(quote or chosen_val):
        return "unclear"
    return "confirmed"


def _restore_keep_old_provenance(
    req: Requirement,
    key: str,
    res: ResolutionItem,
    after: Snapshot,
    before: Optional[Snapshot],
) -> dict[str, object]:
    """Recover exact original label, value, text, quote, source_message, and offsets for keep_old."""
    from app.fallback_extractor import extract_rules_claims
    from app.validator import find_quote_span, validate_claims

    chosen_val = res.value.strip()

    # 1. Explicit prior Snapshot requirement match
    if before is not None:
        for b_req in before.requirements:
            if _ensure_key(b_req) == key:
                b_val = b_req.value or b_req.quote or b_req.text or chosen_val
                if not chosen_val or normalise_value(b_req.topic, b_val) == normalise_value(b_req.topic, chosen_val):
                    return {
                        "key": key,
                        "label": b_req.label,
                        "value": chosen_val or b_req.value or b_req.quote or b_req.text,
                        "text": b_req.text or chosen_val or b_req.value,
                        "quote": b_req.quote,
                        "source_message": b_req.source_message,
                        "start": b_req.start,
                        "end": b_req.end,
                        "user_edited": False,
                    }

    # 2. Provenance supplied directly on ResolutionItem
    if (
        res.source_message
        and res.quote is not None
        and res.start is not None
        and res.end is not None
    ):
        lbl = res.label or _label_from_quote(res.quote, chosen_val)
        return {
            "key": key,
            "label": lbl,
            "value": chosen_val or res.quote,
            "text": res.text or chosen_val or res.quote,
            "quote": res.quote,
            "source_message": res.source_message,
            "start": res.start,
            "end": res.end,
            "user_edited": False,
        }

    # 3. Recover from earlier messages in after.messages
    earlier_msgs = [m for m in after.messages if req.source_message and m.id != req.source_message]
    if not earlier_msgs and len(after.messages) > 1:
        earlier_msgs = list(after.messages[:-1])
    search_order = earlier_msgs + [m for m in after.messages if m not in earlier_msgs]

    candidates = [c for c in (res.quote, res.value) if c and c.strip()]
    req_norm = normalise_value(req.topic, chosen_val) if chosen_val else ""

    # First pass: exact span match of the prior quote/value inside earlier messages (prevents e.g. 'Budget ₹20,000' expanding '₹20,000')
    for msg in search_order:
        if not msg.text.strip():
            continue
        for cand in candidates:
            span = find_quote_span(msg.text, cand)
            if span is not None:
                s, e, exact_q, _ = span
                # Expand bare page number ('3' -> '3-page') or bare account word ('login' -> 'User login') when exact prior quote wasn't given
                if res.quote is None:
                    if req.topic == "pages":
                        tail = msg.text[e : e + 10]
                        m_page_tail = re.match(r"^\s*[-\s]?pages?\b", tail, re.IGNORECASE)
                        if m_page_tail:
                            e = e + m_page_tail.end()
                            exact_q = msg.text[s:e]
                    elif req.topic == "accounts":
                        head_start = max(0, s - 16)
                        head = msg.text[head_start : e + 12]
                        m_acc = re.search(
                            r"\b(?:user|email|social|google|apple|password|admin)\s+(?:login|sign[- ]?in|accounts?)\b",
                            head,
                            re.IGNORECASE,
                        )
                        if m_acc and (head_start + m_acc.start()) <= s and (head_start + m_acc.end()) >= e:
                            s = head_start + m_acc.start()
                            e = head_start + m_acc.end()
                            exact_q = msg.text[s:e]
                lbl = res.label or _label_from_quote(exact_q, chosen_val)
                return {
                    "key": key,
                    "label": lbl,
                    "value": chosen_val or exact_q,
                    "text": res.text or chosen_val or exact_q,
                    "quote": exact_q,
                    "source_message": msg.id,
                    "start": s,
                    "end": e,
                    "user_edited": False,
                }

    # Second pass: fallback deterministic extraction if exact substring changed/differs
    for msg in search_order:
        if not msg.text.strip():
            continue
        raw_claims = extract_rules_claims(msg.text)
        validated, excluded_claims, _ = validate_claims(msg.text, raw_claims)
        all_extracted = validated + excluded_claims

        best_claim: Optional[Claim] = None
        for c in all_extracted:
            c_key = canonical_item_key(c.topic, c.text, c.quote, c.text)
            if c_key != key and c.topic != req.topic:
                continue
            if not chosen_val:
                best_claim = c
                break
            c_norm = normalise_value(c.topic, c.quote or c.text)
            cand_low = chosen_val.lower()
            if (
                c_norm == req_norm
                or cand_low in c.quote.lower()
                or c.quote.lower() in cand_low
                or cand_low in c.text.lower()
            ):
                best_claim = c
                break

        if best_claim is not None:
            return {
                "key": key,
                "label": best_claim.label,
                "value": chosen_val or best_claim.quote or best_claim.text,
                "text": best_claim.text or chosen_val or best_claim.quote,
                "quote": best_claim.quote,
                "source_message": msg.id,
                "start": best_claim.start,
                "end": best_claim.end,
                "user_edited": False,
            }

    fallback_val = chosen_val or req.value or req.text
    fallback_lbl = res.label or _label_from_quote(req.quote or "", fallback_val)
    return {
        "key": key,
        "label": fallback_lbl,
        "value": fallback_val,
        "text": fallback_val,
        "quote": res.quote if res.quote is not None else fallback_val,
        "source_message": req.source_message,
        "start": req.start,
        "end": req.end,
        "user_edited": False,
    }


def apply_resolutions(
    after: Snapshot,
    extra_resolutions: Optional[list[ResolutionItem]] = None,
    before: Optional[Snapshot] = None,
) -> HistoryApplyResponse:
    """Apply user conflict resolutions and deterministically rebuild snapshot.brief."""
    merged_res: dict[str, ResolutionItem] = {r.key: r for r in after.resolutions}
    for r in extra_resolutions or []:
        merged_res[r.key] = r

    updated_reqs: list[Requirement] = []
    for req in after.requirements:
        key = _ensure_key(req)
        res = merged_res.get(key)
        if res is None:
            updated_reqs.append(req.model_copy(update={"key": key}))
            continue

        if res.choice == "custom":
            clean_val = res.value.strip() or req.value
            # Custom edits MUST never be presented as source-backed quotes.
            updated_reqs.append(
                req.model_copy(
                    update={
                        "key": key,
                        "label": "confirmed",
                        "value": clean_val,
                        "text": clean_val,
                        "quote": None,
                        "start": None,
                        "end": None,
                        "user_edited": True,
                    }
                )
            )
        elif res.choice == "keep_old":
            restored = _restore_keep_old_provenance(req, key, res, after, before)
            updated_reqs.append(req.model_copy(update=restored))
        else:  # use_new
            chosen_val = res.value.strip() or req.value
            use_label = _label_from_quote(req.quote or "", chosen_val)
            updated_reqs.append(
                req.model_copy(
                    update={
                        "key": key,
                        "label": use_label,
                        "value": chosen_val,
                        "text": chosen_val,
                    }
                )
            )

    # Rebuild brief deterministically via build_brief (never calls LLM)
    claims: list[Claim] = []
    excluded: list[Claim] = []
    c_idx = 1
    e_idx = 1
    for req in updated_reqs:
        topic_lower = req.topic.strip().lower()
        if topic_lower not in _ALL_TOPICS_SET or req.label == "missing":
            continue
        topic: TopicType = topic_lower  # type: ignore[assignment]
        safe_quote = req.quote if (not req.user_edited and req.quote) else (req.value or req.text or topic)
        item = Claim(
            id=f"e{e_idx}" if req.label == "excluded" else f"c{c_idx}",
            topic=topic,
            label=req.label,
            text=req.text or req.value or safe_quote,
            quote=safe_quote,
            start=req.start or 0,
            end=max((req.end or len(safe_quote)), (req.start or 0) + 1),
            reason="User-edited resolution" if req.user_edited else "Resolved in version history",
            confidence=1.0,
        )
        if req.label == "excluded":
            excluded.append(item)
            e_idx += 1
        else:
            claims.append(item)
            c_idx += 1

    combined_text = "\n".join(m.text for m in after.messages) or " ".join(c.quote for c in claims)
    req_type = detect_request_type(combined_text, claims)
    rebuilt_brief = build_brief(req_type, claims, excluded)

    # Strip quote from any user-edited field so custom values are never shown as source-backed
    edited_topics = {r.topic.lower() for r in updated_reqs if r.user_edited}
    brief_dict = rebuilt_brief.model_dump()
    for field in brief_dict.get("fields", []):
        fname_topic = str(field.get("name", "")).strip().lower().replace(" ", "_")
        if fname_topic in edited_topics:
            field["quote"] = None

    from app.history.packets import build_decision_receipts
    from app.missing import find_missing_topics
    from app.readiness import compute_readiness

    new_snap = after.model_copy(
        update={
            "requirements": updated_reqs,
            "resolutions": list(merged_res.values()),
            "brief": brief_dict,
        }
    )
    missing_topics = find_missing_topics(req_type, claims, excluded)
    diff_after_apply = diff_snapshots(before, new_snap) if before is not None else None
    remaining_blocking = diff_after_apply.blocking if diff_after_apply is not None else []
    readiness_obj = compute_readiness(
        claims=claims,
        excluded=excluded,
        missing=missing_topics,
        snapshot_status=new_snap.status,
        blocking_keys=remaining_blocking,
        requirements=updated_reqs,
        diff_entries=diff_after_apply.entries if diff_after_apply is not None else (),
    ).model_dump()
    receipt_resp = build_decision_receipts(new_snap, before=before, resolutions=list(merged_res.values()))
    return HistoryApplyResponse(
        snapshot=new_snap,
        readiness=readiness_obj,
        decision_receipts=[r.model_dump() for r in receipt_resp.receipts],
    )
