"""Regression tests covering all Phase 8 QA backend & shared findings (Q01-Q03, Q06-Q07, Q10, Q14-Q16)."""

import pytest
from fastapi.testclient import TestClient

from app import main
from app.history.models import HistoryMessage, Requirement, Snapshot

client = TestClient(main.app)


def _offline(monkeypatch: pytest.MonkeyPatch) -> None:
    main.response_cache.clear()
    main.limiter.enabled = False
    monkeypatch.setenv("LLM_API_KEY", "")
    monkeypatch.setenv("LLM_FALLBACK_PROVIDER", "")


def test_q01_and_q02_contradictory_deadlines_and_payments_block_approval(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)

    # Q01 (S1): Conflicting deadlines must NOT combine as one confirmed value or allow approval
    s1 = (
        "Build a 3-page website. Deadline 15 January 2027. Budget ₹20,000. No online payments.\n\n"
        "Additional client input:\nUpdate: deadline 1 February 2027"
    )
    r1 = client.post("/analyze", json={"request_text": s1}).json()
    assert any(ch["topic"] == "deadline" and ch["type"] == "contradiction" for ch in r1["changes"])
    deadline_field = next(f for f in r1["brief"]["fields"] if f["name"] == "Deadline")
    assert deadline_field["status"] == "unclear"
    assert deadline_field["value"] == "To be confirmed"
    assert r1["readiness"]["can_approve"] is False
    assert r1["readiness"]["stage"] == "needs_clarification"

    # Q02: "No online payments. Online payments are compulsory." -> contradiction, not confirmed, blocks approval
    r2 = client.post(
        "/analyze",
        json={"request_text": "Build a website. No online payments. Online payments are compulsory."},
    ).json()
    assert any(ch["topic"] == "payments" and ch["type"] == "contradiction" for ch in r2["changes"])
    assert not any(c["topic"] == "payments" and c["label"] == "confirmed" for c in r2["claims"])
    assert r2["readiness"]["can_approve"] is False
    assert r2["readiness"]["stage"] == "needs_clarification"


def test_q03_readiness_enforces_blockers_even_when_approved_clicked(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)
    s2 = "Build a 3-page bakery website with a contact form. No online payments. Launch on 15 January 2027."
    base = client.post("/analyze", json={"request_text": s2}).json()

    blocked = client.post(
        "/readiness",
        json={
            "claims": base["claims"],
            "excluded": base["excluded"],
            "missing": base["missing"],
            "questions": base["questions"],
            "changes": base["changes"],
            "snapshot_status": "approved",
            "requirement_coverage": base["requirement_coverage"],
        },
    ).json()
    assert blocked["blocker_count"] > 0
    assert blocked["can_approve"] is False
    assert blocked["stage"] != "approved_snapshot"

    # Explicit override allowed ONLY when caller sets allow_override=True and no conflicts exist
    overridden = client.post(
        "/readiness",
        json={
            "claims": base["claims"],
            "excluded": base["excluded"],
            "missing": base["missing"],
            "questions": base["questions"],
            "changes": base["changes"],
            "snapshot_status": "approved",
            "requirement_coverage": base["requirement_coverage"],
            "allow_override": True,
        },
    ).json()
    assert overridden["stage"] == "approved_snapshot"
    assert overridden["can_approve"] is True


def test_q06_template_questions_never_become_confirmed_scope(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)
    prompts = [
        "Build a website.\n[Question to confirm — Website]: Is a CMS or blog needed, or are pages static?",
        "Build a website.\nIs a CMS or blog needed, or are pages static?",
        "Build a website.\n- Is a CMS or blog needed, or are pages static?",
        "Build a website.\n[Question to confirm — E-commerce]: Are online payments included at launch, or is it inquiry/COD only?",
        "Build a website.\n[Question to confirm — Mobile App]: Which platforms are required at launch: Android, iOS, or both?",
        "Build a website.\n[Question to confirm — SaaS]: Are SSO, audit logs, or invite flows needed at launch?",
    ]
    for prompt in prompts:
        res = client.post("/analyze", json={"request_text": prompt}).json()
        confirmed = [(c["topic"], c["quote"].lower()) for c in res["claims"] if c["label"] == "confirmed"]
        assert confirmed == [("deliverable", "website")], f"Unexpected confirmations for: {prompt} -> {confirmed}"


def test_q07_br17_make_website_without_login_confirms_website(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)
    res = client.post("/analyze", json={"request_text": "Make a website without a login."}).json()
    confirmed = {c["topic"] for c in res["claims"] if c["label"] == "confirmed"}
    excluded = {e["topic"] for e in res["excluded"]}
    assert "deliverable" in confirmed
    assert "deliverable" not in excluded
    assert "accounts" in excluded
    assert any(item["item"].lower() == "website" for item in res["brief"]["checklist"])


def test_q10_decision_receipt_infers_decisions_from_ledger_and_diff() -> None:
    m1 = "Build a 3-page website. Deadline 15 January 2027."
    m2 = "Update: deadline 1 February 2027."

    v1 = Snapshot(
        version_id="v1",
        number=1,
        status="approved",
        messages=[HistoryMessage(id="m1", text=m1)],
        requirements=[
            Requirement(
                key="deadline",
                topic="deadline",
                label="confirmed",
                value="15 January 2027",
                quote="15 January 2027",
                source_message="m1",
                start=m1.index("15 January 2027"),
                end=m1.index("15 January 2027") + len("15 January 2027"),
            )
        ],
    )
    v3 = Snapshot(
        version_id="v3",
        number=3,
        status="approved",
        messages=[HistoryMessage(id="m1", text=m1), HistoryMessage(id="m2", text=m2)],
        requirements=[
            Requirement(
                key="deadline",
                topic="deadline",
                label="confirmed",
                value="1 February 2027",
                quote="1 February 2027",
                source_message="m2",
                start=m2.index("1 February 2027"),
                end=m2.index("1 February 2027") + len("1 February 2027"),
            )
        ],
    )

    # Even with empty after.resolutions, before + after OR ledger_events produces a complete receipt
    rec = client.post(
        "/history/receipt",
        json={
            "before": v1.model_dump(),
            "after": v3.model_dump(),
            "ledger_events": [
                {"type": "conflict_resolved", "topic": "deadline", "quote": "1 February 2027"}
            ],
        },
    ).json()
    assert len(rec["receipts"]) == 1
    row = rec["receipts"][0]
    assert row["topic"] == "deadline"
    assert row["original_quote"] == "15 January 2027"
    assert row["reply_quote"] == "1 February 2027"
    assert row["final_value"] == "1 February 2027"


def test_q14_x9_x10_x11_later_scope_instructions_reconciled(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)

    # X9: Include a blog. Do not include a blog. -> surfaces conflict
    x9 = client.post(
        "/analyze",
        json={"request_text": "Build a website. Include a blog. Do not include a blog."},
    ).json()
    assert any(ch["topic"] == "features" and ch["type"] == "contradiction" for ch in x9["changes"])

    # X10: Triple contact form deduplicated to one
    x10 = client.post(
        "/analyze",
        json={"request_text": "Build a website. Add a contact form. Add a contact form. Add a contact form."},
    ).json()
    contact_claims = [c for c in x10["claims"] if c["topic"] == "features" and "contact" in c["quote"].lower()]
    assert len(contact_claims) == 1

    # X11: Optional -> compulsory (both "is now compulsory" and "Actually, make notifications compulsory.")
    x11 = client.post(
        "/analyze",
        json={"request_text": "Build a website. A blog is optional. A blog is now compulsory."},
    ).json()
    assert any(c["topic"] == "features" and c["label"] == "confirmed" and "blog" in c["quote"].lower() for c in x11["claims"])
    assert any(ch["topic"] == "features" and ch["type"] == "update" for ch in x11["changes"])

    x11_make = client.post(
        "/analyze",
        json={"request_text": "Notifications are optional. Actually, make notifications compulsory."},
    ).json()
    notif_claims = [c for c in x11_make["claims"] if c["topic"] == "features" and "notification" in c["quote"].lower()]
    assert len(notif_claims) == 1
    assert notif_claims[0]["label"] == "confirmed"
    assert any(ch["topic"] == "features" and ch["type"] == "update" for ch in x11_make["changes"])


def test_q15_d8_generic_maps_and_no_flexible_budget_node(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)
    d8 = "Build an app with maps and an external API. Deadline is flexible."
    r8 = client.post("/analyze", json={"request_text": d8}).json()
    nodes = {n["id"]: n for n in r8["dependency_graph"]["nodes"]}
    assert nodes["deadline"]["state"] == "unclear"
    assert nodes["deadline"]["quote"] == "flexible"
    assert nodes["budget"]["state"] == "missing"
    assert nodes["budget"]["quote"] is None
    assert "maps_location" in nodes
    assert "map_api_key" in nodes
    assert any(e["from"] == "maps_location" and e["to"] == "map_api_key" for e in r8["dependency_graph"]["edges"])


def test_q16_keep_old_without_before_preserves_exact_span() -> None:
    cases = [
        ("v3", "Budget ₹20,000 for 3 pages.", "Change budget to ₹30,000.", "budget", "₹20,000", "Budget ₹30,000", 7, 14),
        ("v7", "user login with dashboard", "Only email login.", "accounts", "user login", "email login", 0, 10),
        ("v8", "Need 5-page site on ₹18,000", "Make it ₹25,000.", "budget", "₹18,000", "₹25,000", 20, 27),
    ]
    for vid, m1, m2, key, old_val, new_val, exp_s, exp_e in cases:
        res = client.post(
            "/history/apply",
            json={
                "after": {
                    "version_id": vid,
                    "number": 2,
                    "messages": [{"id": "m1", "text": m1}, {"id": "m2", "text": m2}],
                    "requirements": [
                        {
                            "key": key,
                            "topic": key,
                            "label": "confirmed",
                            "value": new_val,
                            "quote": new_val,
                            "source_message": "m2",
                            "start": m2.index(new_val) if new_val in m2 else 0,
                            "end": (m2.index(new_val) + len(new_val)) if new_val in m2 else len(new_val),
                        }
                    ],
                },
                "resolutions": [{"key": key, "choice": "keep_old", "value": old_val}],
            },
        ).json()
        req = next(r for r in res["snapshot"]["requirements"] if r["key"] == key)
        assert req["source_message"] == "m1"
        assert req["start"] == exp_s
        assert req["end"] == exp_e
        assert req["quote"] == old_val
        assert m1[req["start"] : req["end"]] == req["quote"]
