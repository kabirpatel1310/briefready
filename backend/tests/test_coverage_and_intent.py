"""Comprehensive acceptance tests for Feature 1 (Requirement Coverage & Duplicate Prevention)
and Feature 2 (Irrelevant Input, Nonsense Prompt & Non-Project Intent Detection).
"""

import pytest
from fastapi.testclient import TestClient

from app import main
from app.history.models import HistoryMessage, Requirement, Snapshot
from app.models import Question
from app.questions import deduplicate_questions

client = TestClient(main.app)


def _offline(monkeypatch: pytest.MonkeyPatch) -> None:
    main.response_cache.clear()
    main.limiter.enabled = False
    monkeypatch.setenv("LLM_API_KEY", "")
    monkeypatch.setenv("LLM_FALLBACK_PROVIDER", "")


# =============================================================================
# FEATURE 1 — Requirement Coverage & Duplicate-Question Prevention (12+ cases)
# =============================================================================


def test_f1_01_detailed_ecommerce_prompt_suppresses_covered_topics(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)
    prompt = (
        "Build an e-commerce website for selling clothing. The total budget is ₹80,000. "
        "We need the first version delivered by 30 June 2027. The UI should be minimal, modern, "
        "mobile-responsive, and use a dark blue and white colour scheme. Customers should be able "
        "to browse products, add them to their cart, make UPI and card payments, and track their "
        "orders. There should also be an admin dashboard for managing products and orders."
    )
    res = client.post("/analyze", json={"request_text": prompt})
    assert res.status_code == 200
    data = res.json()

    cov = {item["topic"]: item for item in data["requirement_coverage"]}
    for topic in ("deliverable", "goal", "budget", "deadline", "style", "definition_of_done", "payments", "features"):
        assert cov[topic]["status"] == "covered", f"Expected {topic} to be covered, got {cov.get(topic)}"
        assert cov[topic]["suppress_question"] is True

    asked_topics = {q["topic"] for q in data["questions"]}
    for covered_topic in ("budget", "deadline", "style", "definition_of_done", "payments", "goal", "deliverable", "features"):
        assert covered_topic not in asked_topics, f"Covered topic '{covered_topic}' must not be re-asked"

    # Rule G & Case 12: Genuine missing essentials/details (pages, content, hosting) are still asked!
    assert {"pages", "content", "hosting"}.issubset(asked_topics)
    hosting_q = next(q for q in data["questions"] if q["topic"] == "hosting")
    assert "₹80,000" in hosting_q["text"]


def test_f1_02_partial_payment_and_security_generate_targeted_questions(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)
    prompt = "Build an app with a payment system. The application should be secure."
    data = client.post("/analyze", json={"request_text": prompt}).json()
    cov = {item["topic"]: item for item in data["requirement_coverage"]}

    assert cov["payments"]["status"] == "partially_covered"
    assert cov["payments"]["suppress_question"] is False
    assert cov["definition_of_done"]["status"] == "partially_covered"

    q_by_topic = {q["topic"]: q for q in data["questions"]}
    assert "payments" in q_by_topic
    assert "which payment methods" in q_by_topic["payments"]["text"].lower()
    assert "do you need" not in q_by_topic["payments"]["text"].lower()

    assert "definition_of_done" in q_by_topic
    assert "specific security controls" in q_by_topic["definition_of_done"]["text"].lower()
    assert "should the application be secure" not in q_by_topic["definition_of_done"]["text"].lower()


def test_f1_03_optional_feature_and_hypothetical_mention_preserve_status(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)
    prompt = (
        "Build a company website to showcase consulting services. "
        "Customer login would be nice, but it is not compulsory. "
        "Payment integration might be useful in the future."
    )
    data = client.post("/analyze", json={"request_text": prompt}).json()

    confirmed_topics = {c["topic"] for c in data["claims"] if c["label"] == "confirmed"}
    assert "accounts" not in confirmed_topics
    assert "payments" not in confirmed_topics

    cov = {item["topic"]: item for item in data["requirement_coverage"]}
    assert cov["accounts"]["status"] == "optional"
    assert cov["payments"]["status"] in ("unclear", "optional")

    # Optional customer login must NOT become a blocking readiness item
    blocker_topics = {b["linked_topic"] for b in data["readiness"]["blockers"]}
    assert "accounts" not in blocker_topics


def test_f1_04_explicit_exclusion_suppresses_question(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)
    prompt = "We do not need a mobile application. Only a website."
    data = client.post("/analyze", json={"request_text": prompt}).json()

    confirmed_topics = {c["topic"] for c in data["claims"] if c["label"] == "confirmed"}
    assert "deliverable" in confirmed_topics
    assert any(e["topic"] == "platform" for e in data["excluded"])

    cov = {item["topic"]: item for item in data["requirement_coverage"]}
    assert cov["platform"]["status"] == "excluded"
    assert cov["platform"]["suppress_question"] is True
    assert all(q["topic"] != "platform" for q in data["questions"])


def test_f1_05_contradictory_deadlines_flag_conflict_and_block_readiness(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)
    prompt = "Build a 5-page website. We want to launch by June 2027. Actually, the client says August 2027."
    data = client.post("/analyze", json={"request_text": prompt}).json()

    assert any(ch["topic"] == "deadline" and ch["type"] == "contradiction" for ch in data["changes"])
    cov = {item["topic"]: item for item in data["requirement_coverage"]}
    assert cov["deadline"]["status"] == "conflicting"

    q_deadline = next(q for q in data["questions"] if q["topic"] == "deadline")
    assert "June 2027" in q_deadline["text"] and "August 2027" in q_deadline["text"]
    assert q_deadline["priority"] == 1

    assert data["readiness"]["stage"] == "needs_clarification"
    assert data["readiness"]["can_approve"] is False
    assert any(b["kind"] == "unresolved_conflict" and b["linked_topic"] == "deadline" for b in data["readiness"]["blockers"])


def test_f1_06_semantic_duplicate_question_prevention() -> None:
    paraphrases = [
        Question(id="q1", topic="budget", text="What is the available budget?", priority=1, why=""),
        Question(id="q2", topic="budget", text="How much can you spend?", priority=2, why=""),
        Question(id="q3", topic="budget", text="What is your financial limit?", priority=3, why=""),
        Question(id="q4", topic="deadline", text="What is the expected deadline?", priority=4, why=""),
        Question(id="q5", topic="deadline", text="What is your target launch date?", priority=5, why=""),
    ]
    deduped = deduplicate_questions(paraphrases)
    assert len(deduped) == 2
    assert [q.topic for q in deduped] == ["budget", "deadline"]


def test_f1_07_clarification_recalculates_coverage_and_improves_readiness(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)
    initial = "Build an e-commerce website. Budget ₹50,000. Launch by 15 May 2027. Minimal dark blue colour scheme. Mobile-responsive."
    r1 = client.post("/analyze", json={"request_text": initial}).json()
    cov1 = {i["topic"]: i["status"] for i in r1["requirement_coverage"]}
    assert cov1["goal"] == "missing"
    assert any(q["topic"] == "goal" for q in r1["questions"])
    assert r1["readiness"]["can_quote"] is False

    # Client fills open topics (features still missing -> readiness improves without falsely claiming complete)
    updated_text = (
        f"{initial}\n"
        "Clarification - goal: Sell handmade jackets online\n"
        "Clarification - pages: Home, Shop, Product, Cart, Checkout, Contact\n"
        "Clarification - content: Client supplies all photos and descriptions\n"
        "Clarification - hosting: Host on Vercel separately from build budget\n"
    )
    r2 = client.post("/analyze", json={"request_text": updated_text}).json()
    cov2 = {i["topic"]: i["status"] for i in r2["requirement_coverage"]}
    for t in ("goal", "pages", "content", "hosting", "definition_of_done"):
        assert cov2[t] == "covered"
        assert all(q["topic"] != t for q in r2["questions"])
    assert r2["readiness"]["blocker_count"] < r1["readiness"]["blocker_count"]
    assert r2["readiness"]["stage"] == "ready_to_discuss"

    # Once remaining required topic (`features`) is supplied, readiness reaches internal review & approval
    r3 = client.post(
        "/analyze",
        json={
            "request_text": f"{updated_text}Clarification - features: Product catalog, shopping cart, and contact form\n"
        },
    ).json()
    cov3 = {i["topic"]: i["status"] for i in r3["requirement_coverage"]}
    assert cov3["features"] == "covered"
    assert r3["readiness"]["stage"] == "ready_for_internal_review"
    assert r3["readiness"]["can_approve"] is True
    assert r3["readiness"]["can_quote"] is True


def test_f1_08_requirement_change_recalculates_without_destroying_history() -> None:
    v1 = Snapshot(
        version_id="v1",
        number=1,
        status="approved",
        messages=[HistoryMessage(id="m1", text="Build a 3-page website. Budget ₹20,000.")],
        requirements=[
            Requirement(key="pages", topic="pages", label="confirmed", value="3-page", quote="3-page", source_message="m1", start=8, end=14),
            Requirement(key="budget", topic="budget", label="confirmed", value="₹20,000", quote="₹20,000", source_message="m1", start=31, end=38),
        ],
    )
    v2 = Snapshot(
        version_id="v2",
        number=2,
        status="draft",
        messages=[
            HistoryMessage(id="m1", text="Build a 3-page website. Budget ₹20,000."),
            HistoryMessage(id="m2", text="Wait, actually make it 6 pages."),
        ],
        requirements=[
            Requirement(key="pages", topic="pages", label="confirmed", value="6 pages", quote="6 pages", source_message="m2", start=23, end=30),
            Requirement(key="budget", topic="budget", label="confirmed", value="₹20,000", quote="₹20,000", source_message="m1", start=31, end=38),
        ],
    )
    diff = client.post("/history/diff", json={"before": v1.model_dump(), "after": v2.model_dump()}).json()
    assert diff["blocking"] == ["pages"]
    assert v1.version_id == "v1" and v1.status == "approved"


# =============================================================================
# FEATURE 2 — Irrelevant Input, Nonsense & Non-Project Intent Detection
# =============================================================================


@pytest.mark.parametrize(
    ("text", "expected_cat", "expected_substr"),
    [
        ("What's 3 + 3 = ?", "arithmetic", "3 + 3 = 6"),
        ("Hello!", "greeting", "Welcome to BriefReady"),
        ("Tell me a joke.", "unrelated_request", "project requirements"),
        ("Write me a poem about the moon.", "unrelated_request", "project requirements"),
        ("What is the capital of France?", "unrelated_request", "project requirements"),
        ("asdfghjkl", "nonsense", "couldn't recognise"),
        ("🚀🔥✨🎉", "nonsense", "couldn't recognise"),
        (
            "The autumn leaves fell softly across the silent valley while travelers brewed tea beside the river "
            "and talked about classic poetry, astronomy, and mountain trails for hours on end.",
            "unrelated_request",
            "does not look like a client project request",
        ),
    ],
)
def test_f2_non_project_inputs_do_not_create_briefs(
    monkeypatch: pytest.MonkeyPatch, text: str, expected_cat: str, expected_substr: str
) -> None:
    _offline(monkeypatch)
    res = client.post("/analyze", json={"request_text": text})
    assert res.status_code == 200
    data = res.json()
    assert data["intent"]["category"] == expected_cat
    assert data["intent"]["accepted"] is False
    assert expected_substr.lower() in data["intent"]["assistant_message"].lower()
    assert data["claims"] == []
    assert data["excluded"] == []
    assert data["missing"] == []
    assert data["questions"] == []
    assert data["brief"]["fields"] == []
    assert data["brief"]["checklist"] == []
    assert data["dependency_graph"] is None
    assert data["readiness"] is None


def test_f2_empty_and_whitespace_inputs_rejected_cleanly() -> None:
    for bad in ("", "   \n\t  "):
        res_analyze = client.post("/analyze", json={"request_text": bad})
        assert res_analyze.status_code == 422
        assert "error" in res_analyze.json()

        res_intent = client.post("/intake/validate-intent", json={"request_text": bad})
        assert res_intent.status_code == 200
        assert res_intent.json()["category"] == "empty_or_invalid"
        assert res_intent.json()["accepted"] is False


def test_f2_valid_short_detailed_and_ambiguous_project_inputs(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)

    # Case G: Valid short request
    short = client.post(
        "/analyze", json={"request_text": "Build a portfolio website for a photographer."}
    ).json()
    assert short["intent"]["accepted"] is True
    assert short["intent"]["category"] == "valid_project"
    assert any(c["topic"] == "deliverable" and c["label"] == "confirmed" for c in short["claims"])

    # Case F: Ambiguous but potentially valid opener ("I need an app.")
    ambig = client.post("/analyze", json={"request_text": "I need an app."}).json()
    assert ambig["intent"]["accepted"] is True
    assert ambig["intent"]["category"] == "ambiguous_project"
    assert ambig["questions"][0]["text"] == (
        "What kind of application are you planning to build, and who will use it?"
    )

    # Case B (follow-up clarification) & project update
    clar = client.post(
        "/analyze", json={"request_text": "Clarification - budget: ₹40,000"}
    ).json()
    assert clar["intent"]["accepted"] is True
    assert clar["intent"]["category"] == "project_clarification_or_update"

    update = client.post(
        "/analyze",
        json={
            "request_text": "Build a bakery website.",
            "replies": ["Add dark mode"],
            "previous": short,
        },
    ).json()
    assert update["intent"]["accepted"] is True
    assert update["intent"]["category"] == "project_clarification_or_update"


def test_f2_nonsense_then_valid_project_and_repeated_invalids(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _offline(monkeypatch)

    for bad in ("3 + 3", "asdfghjkl", "Hello!"):
        r_bad = client.post("/analyze", json={"request_text": bad}).json()
        assert r_bad["intent"]["accepted"] is False
        assert r_bad["brief"]["fields"] == []

    # Follow immediately with valid request — state must not be polluted
    r_ok = client.post(
        "/analyze",
        json={"request_text": "Build a clinic booking app. Launch by 15 June 2027. Budget ₹60,000."},
    ).json()
    assert r_ok["intent"]["accepted"] is True
    assert r_ok["intent"]["category"] == "valid_project"
    confirmed = {c["topic"] for c in r_ok["claims"] if c["label"] == "confirmed"}
    assert {"deliverable", "deadline", "budget"}.issubset(confirmed)
