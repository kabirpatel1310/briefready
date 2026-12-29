"""Regression tests for Round 3 pre-merge QA remediation (Tiya backend)."""

import pytest
from fastapi.testclient import TestClient

from app.deps.schema import KnowledgeBase, load_knowledge_base
from app.history.diff import apply_resolutions, diff_snapshots
from app.history.keys import normalise_value
from app.history.models import HistoryMessage, Requirement, ResolutionItem, Snapshot
from app import main

client = TestClient(main.app)


def _offline(monkeypatch: pytest.MonkeyPatch) -> None:
    main.response_cache.clear()
    main.limiter.enabled = False
    monkeypatch.setenv("LLM_API_KEY", "")
    monkeypatch.setenv("LLM_FALLBACK_PROVIDER", "")


def test_r3_share_01_hiding_features_redacts_checklist_and_derived_sections(
    monkeypatch: pytest.MonkeyPatch, tmp_path
) -> None:
    db_file = tmp_path / "shares.db"
    monkeypatch.setenv("SHARES_DB_PATH", str(db_file))
    monkeypatch.setenv("ENABLE_SHARES", "true")

    snapshot = {
        "version_id": "v1",
        "number": 1,
        "status": "approved",
        "messages": [{"id": "m1", "role": "client", "text": "Build a bakery website. Budget $500. No blog."}],
        "requirements": [
            {
                "key": "deliverable",
                "topic": "deliverable",
                "label": "confirmed",
                "value": "Website",
                "text": "Website",
                "quote": "website",
                "source_message": "m1",
                "start": 15,
                "end": 22,
            },
            {
                "key": "features:contact form",
                "topic": "features",
                "label": "confirmed",
                "value": "contact form",
                "text": "contact form",
                "quote": "contact form",
                "source_message": "m1",
                "start": 0,
                "end": 12,
            },
            {
                "key": "budget",
                "topic": "budget",
                "label": "confirmed",
                "value": "$500",
                "text": "$500",
                "quote": "$500",
                "source_message": "m1",
                "start": 31,
                "end": 35,
            },
        ],
        "claims": [
            {"id": "c1", "topic": "features", "label": "confirmed", "text": "contact form", "quote": "contact form", "start": 0, "end": 12},
            {"id": "c2", "topic": "budget", "label": "confirmed", "text": "$500", "quote": "$500", "start": 31, "end": 35},
        ],
        "excluded": [
            {"id": "e1", "topic": "features", "label": "excluded", "text": "No blog", "quote": "No blog", "start": 37, "end": 44},
        ],
        "missing": [{"topic": "budget", "impact": "high", "priority": 1, "question": "Budget?"}],
        "brief": {
            "project_type": "Website",
            "fields": [
                {"name": "Deliverable", "value": "Website", "status": "Confirmed", "quote": "website"},
                {"name": "Features", "value": "contact form", "status": "Confirmed", "quote": "contact form"},
                {"name": "Budget", "value": "$500", "status": "Confirmed", "quote": "$500"},
            ],
            "checklist": [
                {"item": "Website", "status": "Confirmed", "quote": "website", "topic": "deliverable"},
                {"item": "contact form", "status": "Confirmed", "quote": "contact form", "topic": "features"},
            ],
            "manual_checklist": ["Hidden secret feature checklist"],
            "exclusions": [{"topic": "features", "item": "No blog", "quote": "No blog"}],
            "needs_clarification": [{"topic": "budget", "issue": "Unclear"}],
        },
        "questions": [{"topic": "budget", "question": "Budget?", "priority": 1}],
        "dependency_graph": {
            "nodes": [
                {"id": "deliverable", "label": "Deliverable", "kind": "decision", "state": "confirmed", "quote": "website"},
                {"id": "features", "label": "Features", "kind": "feature", "state": "confirmed", "quote": "contact form"},
                {"id": "budget", "label": "Budget", "kind": "constraint", "state": "confirmed", "quote": "$500"},
            ],
            "edges": [
                {"from": "features", "to": "budget", "relation": "affects", "effect": "cost", "level": "medium", "why": "Scope affects cost."},
            ],
        },
        "critical_path": [{"topic": "budget", "unblocks": [], "score": 5.0}],
        "risks": [{"id": "budget", "severity": "medium", "title": "Budget cap", "why": "Fixed cap", "quotes": ["$500"]}],
    }

    create_res = client.post(
        "/shares",
        json={
            "snapshot": snapshot,
            "visibility": {
                "evidence_quotes": False,
                "open_questions": False,
                "exclusions": False,
                "change_history": False,
                "original_wording": False,
                "hidden_fields": ["Features", "Budget"],
            },
            "expiry": "24h",
        },
    )
    assert create_res.status_code == 200
    token = create_res.json()["token"]

    view_res = client.get(f"/shares/{token}")
    assert view_res.status_code == 200
    shared = view_res.json()["snapshot"]

    assert shared["messages"] == []
    assert shared["brief"]["checklist"] == []
    assert shared["brief"]["manual_checklist"] == []
    assert [f["name"] for f in shared["brief"]["fields"]] == ["Deliverable"]
    assert shared["brief"]["fields"][0]["quote"] is None
    assert [r["topic"] for r in shared["requirements"]] == ["deliverable"]
    assert shared["claims"] == []
    assert shared["excluded"] == []
    assert shared["missing"] == []
    assert shared["questions"] == []
    assert shared["critical_path"] == []
    assert shared["risks"] == []
    assert [n["id"] for n in shared["dependency_graph"]["nodes"]] == ["deliverable"]
    assert shared["dependency_graph"]["edges"] == []


def test_r3_hist_01_keep_old_preserves_original_provenance_with_and_without_before() -> None:
    m1_text = "Build a 5-page bakery site. Budget ₹20,000. No online payments."
    m2_text = "Make it 8 pages. Budget $500. Add online payments."

    before = Snapshot(
        version_id="v1",
        number=1,
        messages=[HistoryMessage(id="m1", text=m1_text)],
        requirements=[
            Requirement(
                key="pages",
                topic="pages",
                label="confirmed",
                value="5-page",
                text="5 pages",
                quote="5-page",
                source_message="m1",
                start=m1_text.index("5-page"),
                end=m1_text.index("5-page") + len("5-page"),
            ),
            Requirement(
                key="budget",
                topic="budget",
                label="confirmed",
                value="₹20,000",
                text="Budget ₹20,000",
                quote="₹20,000",
                source_message="m1",
                start=m1_text.index("₹20,000"),
                end=m1_text.index("₹20,000") + len("₹20,000"),
            ),
            Requirement(
                key="payments",
                topic="payments",
                label="excluded",
                value="No online payments",
                text="No online payments",
                quote="No online payments",
                source_message="m1",
                start=m1_text.index("No online payments"),
                end=m1_text.index("No online payments") + len("No online payments"),
            ),
        ],
    )
    after = Snapshot(
        version_id="v2",
        number=2,
        messages=[HistoryMessage(id="m1", text=m1_text), HistoryMessage(id="m2", text=m2_text)],
        requirements=[
            Requirement(
                key="pages",
                topic="pages",
                label="confirmed",
                value="8 pages",
                text="8 pages",
                quote="8 pages",
                source_message="m2",
                start=m2_text.index("8 pages"),
                end=m2_text.index("8 pages") + len("8 pages"),
            ),
            Requirement(
                key="budget",
                topic="budget",
                label="confirmed",
                value="$500",
                text="$500",
                quote="$500",
                source_message="m2",
                start=m2_text.index("$500"),
                end=m2_text.index("$500") + len("$500"),
            ),
            Requirement(
                key="payments",
                topic="payments",
                label="confirmed",
                value="online payments",
                text="online payments",
                quote="online payments",
                source_message="m2",
                start=m2_text.index("online payments"),
                end=m2_text.index("online payments") + len("online payments"),
            ),
        ],
    )

    # Without `before` passed (only `after` + keep_old resolutions, matching API clients)
    res_no_before = client.post(
        "/history/apply",
        json={
            "after": after.model_dump(),
            "resolutions": [
                {"key": "pages", "choice": "keep_old", "value": "5-page"},
                {"key": "budget", "choice": "keep_old", "value": "₹20,000"},
                {"key": "payments", "choice": "keep_old", "value": "No online payments"},
            ],
        },
    )
    assert res_no_before.status_code == 200
    reqs_by_key = {r["key"]: r for r in res_no_before.json()["snapshot"]["requirements"]}

    for k in ("pages", "budget", "payments"):
        req = reqs_by_key[k]
        assert req["source_message"] == "m1"
        assert req["start"] is not None and req["end"] is not None
        assert m1_text[req["start"] : req["end"]] == req["quote"]
    assert reqs_by_key["payments"]["label"] == "excluded"
    assert res_no_before.json()["snapshot"]["brief"]["exclusions"]

    # With `before` passed explicitly as well
    res_with_before = apply_resolutions(
        after,
        [ResolutionItem(key="budget", choice="keep_old", value="₹20,000")],
        before=before,
    )
    b_req = next(r for r in res_with_before.snapshot.requirements if r.key == "budget")
    assert b_req.source_message == "m1"
    assert b_req.start == m1_text.index("₹20,000")
    assert b_req.quote == "₹20,000"


def test_r3_hist_02_removal_diff_includes_exact_source_offsets_and_message() -> None:
    m1 = "Build a booking website with contact page, iOS app, and reminders."
    m2 = "Update: remove the contact page, drop iOS, and no longer need reminders."

    before = Snapshot(
        version_id="v1",
        number=1,
        messages=[HistoryMessage(id="m1", text=m1)],
        requirements=[
            Requirement(key="features:contact page", topic="features", label="confirmed", value="contact page", quote="contact page", source_message="m1", start=m1.index("contact page"), end=m1.index("contact page") + 12),
            Requirement(key="platform", topic="platform", label="confirmed", value="iOS", quote="iOS", source_message="m1", start=m1.index("iOS"), end=m1.index("iOS") + 3),
            Requirement(key="features:reminders", topic="features", label="confirmed", value="reminders", quote="reminders", source_message="m1", start=m1.index("reminders"), end=m1.index("reminders") + 9),
        ],
    )
    after = Snapshot(
        version_id="v2",
        number=2,
        messages=[HistoryMessage(id="m1", text=m1), HistoryMessage(id="m2", text=m2)],
        requirements=[],
    )

    diff = diff_snapshots(before, after)
    removed_rows = {e.key: e for e in diff.entries if e.change_type == "removed"}
    assert set(removed_rows.keys()) == {"features:contact page", "platform", "features:reminders"}
    for entry in removed_rows.values():
        assert entry.after is not None
        assert entry.after.source_message == "m2"
        assert entry.after.start is not None and entry.after.end is not None
        assert m2[entry.after.start : entry.after.end] == entry.after.quote


def test_r3_hist_03_equivalent_style_and_deadlines_do_not_conflict() -> None:
    assert normalise_value("style", "blue") == normalise_value("style", "blue style") == "blue"
    assert normalise_value("deadline", "in three weeks") == normalise_value("deadline", "3 weeks")

    before = Snapshot(
        version_id="v1",
        number=1,
        messages=[HistoryMessage(id="m1", text="5-page site in blue.")],
        requirements=[Requirement(key="style", topic="style", label="confirmed", value="blue", quote="blue", source_message="m1", start=15, end=19)],
    )
    after = Snapshot(
        version_id="v2",
        number=2,
        messages=[HistoryMessage(id="m1", text="5-page site in blue."), HistoryMessage(id="m2", text="Keep the blue style.")],
        requirements=[Requirement(key="style", topic="style", label="confirmed", value="blue style", quote="blue style", source_message="m2", start=9, end=19)],
    )
    diff = diff_snapshots(before, after)
    assert diff.summary.conflicting == 0
    assert diff.entries[0].change_type == "unchanged"


def test_r3_ext_01_checkout_respects_no_online_payments_and_preserves_maybe_checkout(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)
    d3 = "Build an order checkout website for a bakery. No online payments."
    res = client.post("/analyze", json={"request_text": d3})
    assert res.status_code == 200
    data = res.json()

    confirmed_topics = {c["topic"] for c in data["claims"] if c["label"] == "confirmed"}
    excluded_topics = {e["topic"] for e in data["excluded"]}
    assert "payments" not in confirmed_topics
    assert "payments" in excluded_topics
    assert "features" in confirmed_topics

    nodes = {n["id"]: n for n in data["dependency_graph"]["nodes"]}
    assert "checkout" in nodes
    assert "order_rules" in nodes
    assert "payment_provider" not in nodes
    assert nodes["payments"]["state"] == "excluded"

    # Standalone hedged checkout still remains payments unclear
    hedged = client.post("/analyze", json={"request_text": "Maybe add a checkout."}).json()
    assert hedged["claims"][0]["topic"] == "payments"
    assert hedged["claims"][0]["label"] == "unclear"


def test_r3_ext_02_and_03_fallback_extraction_and_kb_coverage(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)
    kb = load_knowledge_base()
    assert isinstance(kb, KnowledgeBase)

    # D1: relative word-number deadline + iOS and Android
    d1 = "We need an app for iOS and Android with user login, online payments and an admin panel. Launch in three weeks. Budget not decided."
    r1 = client.post("/analyze", json={"request_text": d1}).json()
    confirmed1 = [c for c in r1["claims"] if c["label"] == "confirmed"]
    assert any(c["topic"] == "deadline" and "three weeks" in c["quote"].lower() for c in confirmed1)
    platform_quotes = {c["quote"].lower() for c in confirmed1 if c["topic"] == "platform"}
    assert {"ios", "android"}.issubset(platform_quotes)

    # D4: email login and Google login
    d4 = "Build a SaaS portal with email login and Google login."
    r4 = client.post("/analyze", json={"request_text": d4}).json()
    acc_quotes = {c["quote"].lower() for c in r4["claims"] if c["topic"] == "accounts"}
    assert "email login" in acc_quotes and "google login" in acc_quotes
    nodes4 = {n["id"] for n in r4["dependency_graph"]["nodes"]}
    assert {"email_signin", "email_delivery", "social_login", "provider_app_registration"}.issubset(nodes4)

    # D5: file upload and real-time chat, no accounts
    d5 = "Create a support portal with file upload and real-time chat. No accounts needed."
    r5 = client.post("/analyze", json={"request_text": d5}).json()
    feat5 = {c["quote"].lower() for c in r5["claims"] if c["topic"] == "features"}
    assert "file upload" in feat5 and "real-time chat" in feat5
    assert any(e["topic"] == "accounts" for e in r5["excluded"])

    # D6: blog and multiple languages
    d6 = "Build a company website with a blog and support for multiple languages."
    r6 = client.post("/analyze", json={"request_text": d6}).json()
    nodes6 = {n["id"] for n in r6["dependency_graph"]["nodes"]}
    assert {"blog_cms", "multilingual", "translation_workflow"}.issubset(nodes6)

    # D8: maps, external API, flexible deadline (must NOT become unclear budget)
    d8 = "Build a delivery tracker with Google Maps and an external API. Deadline is flexible."
    r8 = client.post("/analyze", json={"request_text": d8}).json()
    assert not any(c["topic"] == "budget" for c in r8["claims"])
    assert any(c["topic"] == "deadline" and c["label"] == "unclear" for c in r8["claims"])
    int_quotes = {c["quote"].lower() for c in r8["claims"] if c["topic"] == "integrations"}
    assert any("maps" in q for q in int_quotes) and any("external api" in q for q in int_quotes)

    # D9: custom domain and AI assistant
    d9 = "Build a coaching website on a custom domain with an AI assistant."
    r9 = client.post("/analyze", json={"request_text": d9}).json()
    nodes9 = {n["id"] for n in r9["dependency_graph"]["nodes"]}
    assert {"hosting", "ai_features"}.issubset(nodes9)

    # D10: responsive design and accessibility
    d10 = "Build a clinic site with responsive design and accessibility. Maybe add an admin panel."
    r10 = client.post("/analyze", json={"request_text": d10}).json()
    dod_quotes = {c["quote"].lower() for c in r10["claims"] if c["topic"] == "definition_of_done"}
    assert "responsive design" in dod_quotes and "accessibility" in dod_quotes
    nodes10 = {n["id"] for n in r10["dependency_graph"]["nodes"]}
    assert {"accessibility", "accessibility_checks"}.issubset(nodes10)


def test_r3_residual_02_discovery_markers_and_client_questions(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)

    # Legacy discovery/non-scope markers must never confirm optional features.
    suppressed_cases = [
        "Build a 3-page website.\n[Question to confirm — Website]: Is a CMS or blog needed, or are pages static?",
        "Build a 3-page website.\nDiscovery question (not confirmed scope): Is a CMS or blog needed?",
        "Build a 3-page website.\n- [ ] Confirm with client: blog / CMS needed? (not confirmed scope)",
        "Build a 3-page website.\n* [ ] Confirm with client: blog needed?",
        "Build a 3-page website.\n* [ ] Add a blog",
        "Build a 3-page website. Question for client (not confirmed): Do you need online payments?",
        "Build a 3-page website. Open question - not confirmed scope: admin panel, dark mode, or blog?",
        "Build a 3-page website. Question to ask (not confirmed): Is a blog or contact form needed?",
        "Build a 3-page website. Blog and admin panel (not confirmed scope).",
    ]
    for text in suppressed_cases:
        res = client.post("/analyze", json={"request_text": text}).json()
        confirmed = [(c["topic"], c["quote"].lower()) for c in res["claims"] if c["label"] == "confirmed"]
        assert set(confirmed) == {("pages", "3-page"), ("deliverable", "website")}, (
            f"Unexpected confirmation for: {text!r} -> {confirmed}"
        )

    # Same-line confirmed clause preceding a discovery question must be preserved.
    mixed = "Build a 3-page website with a contact form. Discovery question (not confirmed scope): Is a CMS or blog needed?"
    mixed_res = client.post("/analyze", json={"request_text": mixed}).json()
    mixed_confirmed = {(c["topic"], c["quote"].lower()) for c in mixed_res["claims"] if c["label"] == "confirmed"}
    assert mixed_confirmed == {
        ("pages", "3-page"),
        ("deliverable", "website"),
        ("features", "contact form"),
    }

    # Genuine client requests phrased as questions must still confirm scope.
    request_cases = [
        ("Hi Kabir, can you build a 3-page website?", {("pages", "3-page"), ("deliverable", "website")}),
        ("Need a 3-page site? Budget is ₹20,000.", {("pages", "3-page"), ("deliverable", "site"), ("budget", "budget is ₹20,000")}),
        ("Is a 3-page website possible by next week?", {("pages", "3-page"), ("deliverable", "website")}),
        ("hey :) can you make a 3-page site? clean look pls, no logins", {("pages", "3-page"), ("deliverable", "site")}),
    ]
    for text, expected_subset in request_cases:
        res = client.post("/analyze", json={"request_text": text}).json()
        confirmed = {(c["topic"], c["quote"].lower()) for c in res["claims"] if c["label"] == "confirmed"}
        assert expected_subset.issubset(confirmed), f"Missing scope for {text!r}: got {confirmed}"


def test_r3_residual_01_receipt_keeps_earliest_distinct_evidence_with_duplicate_keys() -> None:
    m1 = "Build a 3-page website. Deadline 15 January 2027."
    m2 = "Update: deadline 1 February 2027."

    before = Snapshot(
        version_id="v2",
        number=2,
        messages=[HistoryMessage(id="m1", text=m1), HistoryMessage(id="m2", text=m2)],
        requirements=[
            Requirement(
                key="deadline",
                topic="deadline",
                label="confirmed",
                value="15 January 2027",
                text="Target date: 15 January 2027",
                quote="15 January 2027",
                source_message="m1",
                start=m1.index("15 January 2027"),
                end=m1.index("15 January 2027") + len("15 January 2027"),
            ),
            Requirement(
                key="deadline",
                topic="deadline",
                label="confirmed",
                value="1 February 2027",
                text="Target date: 1 February 2027",
                quote="1 February 2027",
                source_message="m2",
                start=m2.index("1 February 2027"),
                end=m2.index("1 February 2027") + len("1 February 2027"),
            ),
        ],
    )
    after = Snapshot(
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
                text="Target date: 1 February 2027",
                quote="1 February 2027",
                source_message="m2",
                start=m2.index("1 February 2027"),
                end=m2.index("1 February 2027") + len("1 February 2027"),
            ),
        ],
        resolutions=[
            ResolutionItem(
                key="deadline",
                choice="use_new",
                value="1 February 2027",
                quote="1 February 2027",
            )
        ],
    )

    resp = client.post(
        "/history/receipt",
        json={"before": before.model_dump(), "after": after.model_dump()},
    )
    assert resp.status_code == 200
    items = resp.json()["receipts"]
    assert len(items) == 1
    assert items[0]["original_quote"] == "15 January 2027"
    assert items[0]["reply_quote"] == "1 February 2027"
    assert items[0]["final_value"] == "1 February 2027"


