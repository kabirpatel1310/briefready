"""Tests for Round 3 competitor-driven backend capabilities (A1, A2, A3, B1, B2, Hinglish, Intake)."""

import pytest
from fastapi.testclient import TestClient

from app import main
from app.history.models import HistoryMessage, Requirement, ResolutionItem, Snapshot

client = TestClient(main.app)


def _offline(monkeypatch: pytest.MonkeyPatch) -> None:
    main.response_cache.clear()
    main.limiter.enabled = False
    monkeypatch.setenv("LLM_API_KEY", "")
    monkeypatch.setenv("LLM_FALLBACK_PROVIDER", "")


def test_a1_a2_guided_judge_flow_and_canonical_readiness_blockers(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)

    # Stage 1: Decision ledger sample input (Page 9)
    r1 = client.post(
        "/analyze",
        json={"request_text": "Build a 3-page website. No online payments. Budget 20,000."},
    )
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["readiness"]["stage"] == "ready_to_discuss"
    assert d1["readiness"]["can_approve"] is False
    assert d1["readiness"]["can_quote"] is False
    assert d1["readiness"]["blocker_count"] >= 1
    assert "unknown" in d1["readiness"]["unknowns_note"].lower()

    # Follow-up conflict on deadline blocks approval & quoting
    res_conflict = client.post(
        "/readiness",
        json={
            "claims": d1["claims"],
            "excluded": d1["excluded"],
            "missing": [],
            "questions": [],
            "changes": [
                {
                    "topic": "deadline",
                    "type": "contradiction",
                    "old": {"value": "15 Jan", "quote": "15 Jan"},
                    "new": {"value": "1 Jan", "quote": "1 Jan"},
                    "resolution": None,
                }
            ],
            "snapshot_status": "draft",
        },
    ).json()
    assert res_conflict["stage"] == "needs_clarification"
    assert res_conflict["can_approve"] is False
    assert any(b["kind"] == "unresolved_conflict" and b["linked_topic"] == "deadline" for b in res_conflict["blockers"])

    # Resolving that conflict clears the exact blocker and advances stage
    res_resolved = client.post(
        "/readiness",
        json={
            "claims": d1["claims"],
            "excluded": d1["excluded"],
            "missing": [],
            "questions": [],
            "changes": [
                {
                    "topic": "deadline",
                    "type": "contradiction",
                    "old": {"value": "15 Jan", "quote": "15 Jan"},
                    "new": {"value": "1 Jan", "quote": "1 Jan"},
                    "resolution": "keep_old",
                }
            ],
            "snapshot_status": "approved",
        },
    ).json()
    assert res_resolved["stage"] == "approved_snapshot"
    assert res_resolved["can_approve"] is True
    assert res_resolved["can_quote"] is True


def test_a3_change_packet_respects_not_estimated_and_rejected_baseline() -> None:
    m1 = "Build a 3-page website. No online payments. Budget 20,000."
    m2 = "Make it 5 pages and add checkout. Launch in two weeks."

    v1 = Snapshot(
        version_id="v1",
        number=1,
        status="approved",
        messages=[HistoryMessage(id="m1", text=m1)],
        requirements=[
            Requirement(key="deliverable", topic="deliverable", label="confirmed", value="website", quote="website", source_message="m1", start=m1.index("website"), end=m1.index("website") + 7),
            Requirement(key="pages", topic="pages", label="confirmed", value="3-page", quote="3-page", source_message="m1", start=m1.index("3-page"), end=m1.index("3-page") + 6),
            Requirement(key="payments", topic="payments", label="excluded", value="No online payments", quote="No online payments", source_message="m1", start=m1.index("No online payments"), end=m1.index("No online payments") + 18),
            Requirement(key="budget", topic="budget", label="confirmed", value="20,000", quote="20,000", source_message="m1", start=m1.index("20,000"), end=m1.index("20,000") + 6),
        ],
    )
    v2 = Snapshot(
        version_id="v2",
        number=2,
        status="draft",
        messages=[HistoryMessage(id="m1", text=m1), HistoryMessage(id="m2", text=m2)],
        requirements=[
            Requirement(key="deliverable", topic="deliverable", label="confirmed", value="website", quote="website", source_message="m1", start=m1.index("website"), end=m1.index("website") + 7),
            Requirement(key="pages", topic="pages", label="confirmed", value="5 pages", quote="5 pages", source_message="m2", start=m2.index("5 pages"), end=m2.index("5 pages") + 7),
            Requirement(key="payments", topic="payments", label="excluded", value="No online payments", quote="No online payments", source_message="m1", start=m1.index("No online payments"), end=m1.index("No online payments") + 18),
            Requirement(key="features:checkout", topic="features", label="confirmed", value="checkout", quote="checkout", source_message="m2", start=m2.index("checkout"), end=m2.index("checkout") + 8),
            Requirement(key="budget", topic="budget", label="confirmed", value="20,000", quote="20,000", source_message="m1", start=m1.index("20,000"), end=m1.index("20,000") + 6),
            Requirement(key="deadline", topic="deadline", label="confirmed", value="two weeks", quote="in two weeks", source_message="m2", start=m2.index("in two weeks"), end=m2.index("in two weeks") + 12),
        ],
    )

    # Without user-entered cost/time, both stay 'not estimated'; reject leaves baseline intact
    pkt_default = client.post(
        "/history/change-packet",
        json={
            "before": v1.model_dump(),
            "after": v2.model_dump(),
            "reviewer_decision": "rejected",
        },
    )
    assert pkt_default.status_code == 200
    body = pkt_default.json()
    assert body["proposed_cost"] == "not estimated"
    assert body["proposed_time"] == "not estimated"
    assert body["reviewer_decision"] == "rejected"
    assert body["baseline_status"] == "approved"
    assert body["baseline_mutated"] is False
    assert any(row["key"] == "pages" for row in body["conflicting"])
    assert any(row["key"] == "features:checkout" for row in body["added"])
    assert any(ex["quote"] == "No online payments" for ex in body["exclusions"])
    assert "not estimated" in body["markdown"]

    # With explicit user cost/time entries
    pkt_custom = client.post(
        "/history/change-packet",
        json={
            "before": v1.model_dump(),
            "after": v2.model_dump(),
            "proposed_cost": "₹5,000 extra",
            "proposed_time": "+1 week",
            "reviewer_decision": "approved",
        },
    ).json()
    assert pkt_custom["proposed_cost"] == "₹5,000 extra"
    assert pkt_custom["proposed_time"] == "+1 week"


def test_b1_decision_receipt_provenance_and_share_redaction(
    monkeypatch: pytest.MonkeyPatch, tmp_path
) -> None:
    monkeypatch.setenv("SHARES_DB_PATH", str(tmp_path / "receipt_shares.db"))
    monkeypatch.setenv("ENABLE_SHARES", "true")

    m1 = "Build a 3-page website. Budget ₹20,000."
    m2 = "Change budget to $500 and 5 pages."

    v1 = Snapshot(
        version_id="v1",
        number=1,
        messages=[HistoryMessage(id="m1", text=m1)],
        requirements=[
            Requirement(key="budget", topic="budget", label="confirmed", value="₹20,000", quote="₹20,000", source_message="m1", start=m1.index("₹20,000"), end=m1.index("₹20,000") + 7),
            Requirement(key="pages", topic="pages", label="confirmed", value="3-page", quote="3-page", source_message="m1", start=m1.index("3-page"), end=m1.index("3-page") + 6),
        ],
    )
    v2 = Snapshot(
        version_id="v2",
        number=2,
        created_at="2026-12-27T17:00:00Z",
        messages=[HistoryMessage(id="m1", text=m1), HistoryMessage(id="m2", text=m2)],
        requirements=[
            Requirement(key="budget", topic="budget", label="confirmed", value="$500", quote="$500", source_message="m2", start=m2.index("$500"), end=m2.index("$500") + 4),
            Requirement(key="pages", topic="pages", label="confirmed", value="5 pages", quote="5 pages", source_message="m2", start=m2.index("5 pages"), end=m2.index("5 pages") + 7),
        ],
    )

    applied = client.post(
        "/history/apply",
        json={
            "before": v1.model_dump(),
            "after": v2.model_dump(),
            "resolutions": [
                {"key": "budget", "choice": "keep_old", "value": "₹20,000"},
                {"key": "pages", "choice": "custom", "value": "4 agreed pages"},
            ],
        },
    ).json()

    receipts = {r["key"]: r for r in applied["decision_receipts"]}
    assert receipts["budget"]["original_quote"] == "₹20,000"
    assert receipts["budget"]["original_source_message"] == "m1"
    assert receipts["budget"]["user_edited"] is False
    assert receipts["pages"]["user_edited"] is True
    assert receipts["pages"]["reply_quote"] is None

    rec_res = client.post(
        "/history/receipt",
        json={"after": applied["snapshot"], "before": v1.model_dump()},
    ).json()
    assert "legal e-signature" in rec_res["provenance_notice"].lower()
    assert len(rec_res["receipts"]) == 2

    # Ensure shares redact hidden budget receipts + quotes
    snap_with_receipts = dict(applied["snapshot"])
    snap_with_receipts["decision_receipts"] = rec_res["receipts"]
    snap_with_receipts["readiness"] = applied["readiness"]

    created = client.post(
        "/shares",
        json={
            "snapshot": snap_with_receipts,
            "visibility": {
                "evidence_quotes": False,
                "original_wording": False,
                "open_questions": False,
                "exclusions": True,
                "change_history": True,
                "hidden_fields": ["Budget"],
            },
            "expires_in": "1h",
        },
    ).json()
    fetched = client.get(f"/shares/{created['token']}").json()["snapshot"]
    assert all(r["topic"] != "budget" for r in fetched["decision_receipts"])
    assert all(r["original_quote"] is None for r in fetched["decision_receipts"])


def test_b2_decision_impact_sandbox_is_non_mutating_and_optional(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)
    base_res = client.post(
        "/analyze",
        json={"request_text": "Build a 3-page website. No online payments."},
    ).json()

    orig_claims_snapshot = list(base_res["claims"])
    orig_excluded_snapshot = list(base_res["excluded"])

    sandbox_res = client.post(
        "/impact/sandbox",
        json={
            "claims": base_res["claims"],
            "excluded": base_res["excluded"],
            "action": "toggle_optional",
            "topic": "payments",
            "value": "optional Stripe checkout",
            "baseline_status": "approved",
        },
    )
    assert sandbox_res.status_code == 200
    sb = sandbox_res.json()
    assert sb["hypothetical"] is True
    assert sb["mutates_snapshot"] is False
    assert sb["proposed_label"] == "unclear"  # Previewing optional payment CANNOT confirm it
    assert sb["confirmed_exclusions_preserved"] is True
    assert any(n["id"] == "payment_provider" for n in sb["after_graph"]["nodes"])
    assert "payment_provider" in sb["added_nodes"]
    assert len(sb["added_edges"]) >= 1
    assert sb["impact_reasons"]

    # Baseline caller objects remain identical
    assert base_res["claims"] == orig_claims_snapshot
    assert base_res["excluded"] == orig_excluded_snapshot


def test_p2_hinglish_support_and_chat_transcript_intake(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)

    hinglish = (
        "Bakery ke liye website chahiye, 5 pages, budget 20 hazaar, "
        "online payment nahi chahiye, shayad booking chahiye, 3 hafte mein."
    )
    res = client.post("/analyze", json={"request_text": hinglish})
    assert res.status_code == 200
    data = res.json()

    for c in data["claims"] + data["excluded"]:
        assert hinglish[c["start"] : c["end"]] == c["quote"]

    assert any(e["topic"] == "payments" and "nahi chahiye" in e["quote"].lower() for e in data["excluded"])
    assert any(c["topic"] == "features" and c["label"] == "unclear" and "shayad" in c["quote"].lower() for c in data["claims"])
    assert any(c["topic"] == "budget" and c["label"] == "confirmed" for c in data["claims"])
    assert any(c["topic"] == "deadline" and c["label"] == "confirmed" for c in data["claims"])

    # Stateless chat/plain-text intake
    normalise_check = client.post(
        "/intake/parse",
        json={
            "filename": "whatsapp_chat.txt",
            "raw_text": (
                "[27/12/2026, 10:15 AM] Priya: Build a 3-page bakery website.\n"
                "[27/12/2026, 10:16 AM] Priya: No online payments, budget ₹20,000."
            ),
        },
    )
    assert normalise_check.status_code == 200
    parsed = normalise_check.json()
    assert parsed["retained"] is False
    assert parsed["message_count"] == 2
    assert parsed["messages"][0]["id"] == "m1"
    assert "3-page bakery website" in parsed["combined_text"]
