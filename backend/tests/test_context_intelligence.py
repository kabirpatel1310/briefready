"""Dedicated regression tests for context-aware clarification intelligence, deadlines, budgets, and IND-07."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models import Question
from app.questions import deduplicate_questions

client = TestClient(app)


def _offline(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_PROVIDER", "groq")
    monkeypatch.setenv("LLM_API_KEY", "")
    monkeypatch.setenv("LLM_BASE_URL", "http://127.0.0.1:1/v1")
    monkeypatch.setenv("PYTHON_DOTENV_DISABLED", "1")
    monkeypatch.setenv("ENABLE_RESPONSE_CACHE", "false")
    monkeypatch.setenv("VERIFY", "false")


def test_relative_and_explicit_deadlines_never_reask_deadline(monkeypatch: pytest.MonkeyPatch) -> None:
    _offline(monkeypatch)
    prompts = [
        "I need this project completed within one week.",
        "Build a website within one week.",
        "Build a website in 7 days.",
        "Build a website within two weeks.",
        "Build a website by tomorrow.",
        "Build a website by next Friday.",
        "Build a website before the end of this month.",
        "Build a website by 15 January 2027.",
        "Build a website within 48 hours.",
        "Build a website. Deadline one week.",
    ]
    for text in prompts:
        res = client.post("/analyze", json={"request_text": text}).json()
        assert any(c["topic"] == "deadline" and c["label"] == "confirmed" for c in res["claims"]), (
            f"Deadline not confirmed for: {text!r} -> {res['claims']}"
        )
        assert not any(q["topic"] == "deadline" for q in res["questions"]), (
            f"Redundant deadline question asked for: {text!r} -> {res['questions']}"
        )


def test_urgent_and_flexible_deadlines_use_contextual_followups(monkeypatch: pytest.MonkeyPatch) -> None:
    _offline(monkeypatch)
    r_asap = client.post("/analyze", json={"request_text": "Build a website as soon as possible."}).json()
    dl_q = [q["text"] for q in r_asap["questions"] if q["topic"] == "deadline"]
    assert dl_q and "urgent" in dl_q[0].lower()

    r_flex = client.post("/analyze", json={"request_text": "Build a website. Deadline is flexible."}).json()
    dl_flex_q = [q["text"] for q in r_flex["questions"] if q["topic"] == "deadline"]
    assert dl_flex_q and "flexible" in dl_flex_q[0].lower()


def test_budget_ranges_caps_and_undecided_handling(monkeypatch: pytest.MonkeyPatch) -> None:
    _offline(monkeypatch)
    for text in (
        "Build a website. Budget is ₹20,000.",
        "Build a website. Budget is INR 50,000.",
        "Build a website. Budget is 20k.",
        "Build a website. Maximum budget is ₹30,000.",
        "Build a website. Budget is between ₹20,000 and ₹30,000.",
    ):
        res = client.post("/analyze", json={"request_text": text}).json()
        b_claims = [c for c in res["claims"] if c["topic"] == "budget" and c["label"] == "confirmed"]
        assert b_claims, f"Budget not confirmed for: {text!r}"
        assert not any(q["topic"] == "budget" for q in res["questions"]), f"Redundant budget Q for: {text!r}"

    r_range = client.post("/analyze", json={"request_text": "Build a website. Budget is between ₹20,000 and ₹30,000."}).json()
    assert any("20,000" in c["quote"] and "30,000" in c["quote"] for c in r_range["claims"] if c["topic"] == "budget")

    r_und = client.post("/analyze", json={"request_text": "Build a website. Budget is undecided for now."}).json()
    b_q = [q["text"] for q in r_und["questions"] if q["topic"] == "budget"]
    assert b_q and "mvp" in b_q[0].lower()


def test_bakery_full_spec_suppresses_all_answered_and_excluded_questions(monkeypatch: pytest.MonkeyPatch) -> None:
    _offline(monkeypatch)
    text = (
        "Build a five-page bakery website with a contact form. "
        "No login or online payments. Budget ₹25,000. Deadline one week."
    )
    res = client.post("/analyze", json={"request_text": text}).json()
    conf = {c["topic"] for c in res["claims"] if c["label"] == "confirmed"}
    excl = {e["topic"] for e in res["excluded"]}
    q_topics = {q["topic"] for q in res["questions"]}

    assert {"deliverable", "pages", "features", "budget", "deadline"}.issubset(conf)
    assert {"accounts", "payments"}.issubset(excl)
    assert not q_topics.intersection({"deliverable", "pages", "features", "accounts", "payments", "budget", "deadline"})


def test_deadline_semantic_deduplication() -> None:
    qs = [
        Question(id="q1", topic="deadline", text="What is your deadline?", priority=1, why=""),
        Question(id="q2", topic="deadline", text="When should we deliver?", priority=2, why=""),
        Question(id="q3", topic="deadline", text="What is your expected completion date?", priority=3, why=""),
        Question(id="q4", topic="deadline", text="What is the project timeline?", priority=4, why=""),
    ]
    deduped = deduplicate_questions(qs)
    assert len(deduped) == 1


def test_ind07_and_hinglish_cross_clause_platform_negations(monkeypatch: pytest.MonkeyPatch) -> None:
    _offline(monkeypatch)
    # Primary IND-07 case
    r = client.post("/analyze", json={"request_text": "Android app banana hai, iOS abhi nahi chahiye. Launch 25 April 2027 tak."}).json()
    assert any(c["topic"] == "deliverable" and c["label"] == "confirmed" for c in r["claims"])
    assert any(c["topic"] == "platform" and c["label"] == "confirmed" and c["quote"].lower() == "android" for c in r["claims"])
    assert any(e["topic"] == "platform" and "ios" in e["quote"].lower() for e in r["excluded"])
    assert not any(ch["type"] == "contradiction" for ch in r["changes"])

    # English equivalent
    r_en = client.post("/analyze", json={"request_text": "Build an Android app, but no iOS version."}).json()
    assert any(c["topic"] == "platform" and c["label"] == "confirmed" and c["quote"].lower() == "android" for c in r_en["claims"])
    assert any(e["topic"] == "platform" and "ios" in e["quote"].lower() for e in r_en["excluded"])

    # Both requested
    r_both = client.post("/analyze", json={"request_text": "Android aur iOS dono chahiye."}).json()
    plat_conf = {c["quote"].lower() for c in r_both["claims"] if c["topic"] == "platform" and c["label"] == "confirmed"}
    assert {"android", "ios"}.issubset(plat_conf)

    # Android excluded, iOS confirmed
    r_flip = client.post("/analyze", json={"request_text": "Android nahi, sirf iOS chahiye."}).json()
    assert any(e["topic"] == "platform" and "android" in e["quote"].lower() for e in r_flip["excluded"])
    assert any(c["topic"] == "platform" and c["label"] == "confirmed" and c["quote"].lower() == "ios" for c in r_flip["claims"])

    # Website yes, login no
    r_acc = client.post("/analyze", json={"request_text": "Website chahiye, login nahi chahiye."}).json()
    assert any(c["topic"] == "deliverable" and c["label"] == "confirmed" for c in r_acc["claims"])
    assert any(e["topic"] == "accounts" for e in r_acc["excluded"])
