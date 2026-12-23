"""Tests for Task B: deterministic Clarification parser and question limit 10."""

from fastapi.testclient import TestClient

from app import main
from app.llm_client import LLMUnavailable
from app.missing import find_missing_topics
from app.models import Claim
from app.questions import build_questions

client = TestClient(main.app)


def _setup_rules_mode(monkeypatch) -> None:
    main.response_cache.clear()
    main.limiter.enabled = False
    monkeypatch.setenv("VERIFY", "false")
    monkeypatch.setattr(
        main,
        "call_json",
        lambda *_a, **_kw: (_ for _ in ()).throw(LLMUnavailable("offline")),
    )


def test_clarification_confirms_goal_and_raises_completeness(monkeypatch) -> None:
    _setup_rules_mode(monkeypatch)

    base = client.post("/analyze", json={"request_text": "Build a modern website quickly."}).json()
    assert any(m["topic"] == "goal" for m in base["missing"])
    assert any(q["topic"] == "goal" for q in base["questions"])
    base_stated = base["completeness"]["stated"]

    text = "Build a modern website quickly.\nClarification - goal: Sell cakes online"
    res = client.post("/analyze", json={"request_text": text}).json()

    assert res["completeness"]["stated"] == base_stated + 1
    assert not any(m["topic"] == "goal" for m in res["missing"])
    assert not any(q["topic"] == "goal" for q in res["questions"])

    goal_claim = next(c for c in res["claims"] if c["topic"] == "goal")
    assert goal_claim["label"] == "confirmed"
    assert goal_claim["quote"] == "Sell cakes online"
    assert text[goal_claim["start"] : goal_claim["end"]] == goal_claim["quote"]
    assert goal_claim["reason"] == "Answered in clarification"
    assert goal_claim["confidence"] == 1.0

    goal_field = next(f for f in res["brief"]["fields"] if f["name"] == "Goal")
    assert goal_field["status"] == "confirmed"
    assert goal_field["value"] == "Sell cakes online"


def test_clarification_skip_values_ignored(monkeypatch) -> None:
    _setup_rules_mode(monkeypatch)

    text = (
        "Build a modern website quickly.\n"
        "Clarification - goal: Not sure\n"
        "Clarification - features: Something else"
    )
    res = client.post("/analyze", json={"request_text": text}).json()
    assert any(m["topic"] == "goal" for m in res["missing"])
    assert not any(c["topic"] == "goal" for c in res["claims"])
    assert not any(c["topic"] == "features" for c in res["claims"])


def test_clarification_no_payments_integrations_none_and_multi_feature(monkeypatch) -> None:
    _setup_rules_mode(monkeypatch)

    text = (
        "Build a website with a contact form.\n"
        "Clarification - payments: No payments\n"
        "Clarification - integrations: None\n"
        "Clarification - features: dark mode"
    )
    res = client.post("/analyze", json={"request_text": text}).json()
    excl_by_topic = {e["topic"]: e for e in res["excluded"]}
    assert excl_by_topic["payments"]["quote"] == "No payments"
    assert excl_by_topic["integrations"]["quote"] == "None"
    feat_quotes = [c["quote"].lower() for c in res["claims"] if c["topic"] == "features" and c["label"] == "confirmed"]
    assert "contact form" in feat_quotes
    assert "dark mode" in feat_quotes
    assert res["changes"] == []


def test_clarification_hedged_negated_and_vague_answers(monkeypatch) -> None:
    _setup_rules_mode(monkeypatch)

    # Hedged -> unclear (confidence 0.8)
    t_hedge = "Build a website.\nClarification - payments: Maybe Stripe later"
    r_hedge = client.post("/analyze", json={"request_text": t_hedge}).json()
    p_claim = next(c for c in r_hedge["claims"] if c["topic"] == "payments")
    assert p_claim["label"] == "unclear"
    assert p_claim["confidence"] == 0.8
    assert t_hedge[p_claim["start"] : p_claim["end"]] == p_claim["quote"]

    # Negated -> excluded (confidence 0.8)
    t_neg = "Build a website.\nClarification - accounts: No user accounts needed"
    r_neg = client.post("/analyze", json={"request_text": t_neg}).json()
    a_excl = next(e for e in r_neg["excluded"] if e["topic"] == "accounts")
    assert a_excl["label"] == "excluded"
    assert a_excl["confidence"] == 0.8
    assert t_neg[a_excl["start"] : a_excl["end"]] == a_excl["quote"]

    # Vague ("ASAP", "modern") -> unclear (confidence 0.8)
    t_vague = "Build a website.\nClarification - deadline: ASAP\nClarification - style: modern"
    r_vague = client.post("/analyze", json={"request_text": t_vague}).json()
    d_claim = next(c for c in r_vague["claims"] if c["topic"] == "deadline")
    s_claim = next(c for c in r_vague["claims"] if c["topic"] == "style")
    assert d_claim["label"] == "unclear" and d_claim["confidence"] == 0.8
    assert s_claim["label"] == "unclear" and s_claim["confidence"] == 0.8


def test_clarification_unknown_topic_uppercase_crlf_last_wins_and_emoji(monkeypatch) -> None:
    _setup_rules_mode(monkeypatch)

    text = (
        "🎨 Build a website.\r\n"
        "Clarification - unknown_topic: Ignored value  \r\n"
        "CLARIFICATION — goal: First goal  \r\n"
        "Clarification - goal: Sell handmade ceramics online   \r\n"
    )
    res = client.post("/analyze", json={"request_text": text}).json()
    assert not any(c["topic"] == "unknown_topic" for c in res["claims"])
    goals = [c for c in res["claims"] if c["topic"] == "goal"]
    assert len(goals) == 1
    assert goals[0]["quote"] == "Sell handmade ceramics online"
    assert text[goals[0]["start"] : goals[0]["end"]] == goals[0]["quote"]


def test_clarification_not_sent_to_llm_and_removes_vague_chip(monkeypatch) -> None:
    main.response_cache.clear()
    main.limiter.enabled = False
    monkeypatch.setenv("VERIFY", "false")
    seen_prompts: list[str] = []

    def _mock_llm(_sys, user_prompt):
        seen_prompts.append(user_prompt)
        return {
            "claims": [
                {"topic": "deliverable", "label": "confirmed", "text": "Website", "quote": "website", "reason": "Named", "confidence": 0.95},
                {"topic": "style", "label": "unclear", "text": "Modern", "quote": "modern", "reason": "Vague", "confidence": 0.9},
            ]
        }

    monkeypatch.setattr(main, "call_json", _mock_llm)

    text = "Build a modern website.\nClarification - style: Brutalist Swiss typography"
    res = client.post("/analyze", json={"request_text": text}).json()
    assert seen_prompts and "Clarification -" not in seen_prompts[0]
    style_claims = [c for c in res["claims"] if c["topic"] == "style"]
    assert len(style_claims) == 1
    assert style_claims[0]["label"] == "confirmed"
    assert style_claims[0]["quote"] == "Brutalist Swiss typography"
    assert not any(v["term"].lower() == "modern" for v in res["vague_terms"])


def test_clarification_contradiction_with_already_confirmed_topic(monkeypatch) -> None:
    _setup_rules_mode(monkeypatch)

    text = "Build a 3-page website. Launch on 15 Jan.\nClarification - deadline: 1 Jan"
    res = client.post("/analyze", json={"request_text": text}).json()
    deadline_claims = [c for c in res["claims"] if c["topic"] == "deadline"]
    assert len(deadline_claims) == 1
    assert deadline_claims[0]["quote"] == "1 Jan"
    assert any(
        ch["topic"] == "deadline"
        and ch["type"] == "contradiction"
        and ch["old"]["quote"] == "15 Jan"
        and ch["new"]["quote"] == "1 Jan"
        and ch["resolution"] is None
        for ch in res["changes"]
    )


def test_question_list_reaches_ten_items() -> None:
    claims = [
        Claim(id="c1", topic="style", label="unclear", text="Modern", quote="modern", start=0, end=6, reason="Vague", confidence=0.9),
    ]
    missing = find_missing_topics("website", claims, [])
    questions = build_questions(claims, missing)
    assert len(questions) == 10
    assert [q.priority for q in questions] == list(range(1, 11))
