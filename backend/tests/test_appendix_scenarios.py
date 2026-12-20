"""Tests covering Playbook Appendix A (10 requests) and Appendix B (5 reply scenarios)."""

from fastapi.testclient import TestClient

from app import main
from app.llm_client import LLMUnavailable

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


def test_appendix_a_starter_requests(monkeypatch) -> None:
    _setup_rules_mode(monkeypatch)

    # 1. Build a modern website quickly.
    r1 = client.post("/analyze", json={"request_text": "Build a modern website quickly."}).json()
    assert {c["topic"] for c in r1["claims"] if c["label"] == "confirmed"} >= {"deliverable"}
    assert {c["topic"] for c in r1["claims"] if c["label"] == "unclear"} >= {"style", "deadline"}
    assert {m["topic"] for m in r1["missing"]} >= {"goal", "pages", "content", "budget"}

    # 2. Need a 3-page website for my bakery, logo is ready.
    r2 = client.post(
        "/analyze",
        json={"request_text": "Need a 3-page website for my bakery, logo is ready."},
    ).json()
    conf2 = {c["topic"] for c in r2["claims"] if c["label"] == "confirmed"}
    assert {"deliverable", "pages"}.issubset(conf2)
    assert {"deadline", "budget"}.issubset({m["topic"] for m in r2["missing"]})

    # 3. Maybe add a checkout. -> checkout unclear (never confirmed)
    r3 = client.post("/analyze", json={"request_text": "Maybe add a checkout."}).json()
    assert not any(c["label"] == "confirmed" for c in r3["claims"])
    assert any(c["topic"] == "payments" and c["label"] == "unclear" for c in r3["claims"])

    # 4. No online payments. -> payments excluded
    r4 = client.post("/analyze", json={"request_text": "No online payments."}).json()
    assert any(e["topic"] == "payments" and e["label"] == "excluded" for e in r4["excluded"])

    # 5. Make a simple app for tracking expenses, ideally with dark mode, ASAP.
    r5 = client.post(
        "/analyze",
        json={"request_text": "Make a simple app for tracking expenses, ideally with dark mode, ASAP."},
    ).json()
    conf5 = {c["topic"] for c in r5["claims"] if c["label"] == "confirmed"}
    unc5 = {c["topic"] for c in r5["claims"] if c["label"] == "unclear"}
    assert "deliverable" in conf5
    assert {"style", "deadline"}.issubset(unc5)
    assert "platform" in {m["topic"] for m in r5["missing"]}

    # 7. Landing page, hero section, contact form, launch on 15 Jan, budget 500.
    r7 = client.post(
        "/analyze",
        json={"request_text": "Landing page, hero section, contact form, launch on 15 Jan, budget 500."},
    ).json()
    conf7 = {c["topic"] for c in r7["claims"] if c["label"] == "confirmed"}
    assert {"deliverable", "features", "deadline", "budget"}.issubset(conf7)

    # 8. Hey can u do my site, no blog, no login, keep it clean
    r8 = client.post(
        "/analyze",
        json={"request_text": "Hey can u do my site, no blog, no login, keep it clean"},
    ).json()
    excl8 = {e["topic"] for e in r8["excluded"]}
    assert {"features", "accounts"}.issubset(excl8)
    assert any(c["topic"] == "style" and c["label"] == "unclear" for c in r8["claims"])


def test_appendix_b_reply_scenarios(monkeypatch) -> None:
    _setup_rules_mode(monkeypatch)

    # Scenario 1: deadline contradiction
    p1 = client.post("/analyze", json={"request_text": "Build a website. Launch on 15 Jan"}).json()
    s1 = client.post(
        "/analyze",
        json={
            "request_text": "Build a website. Launch on 15 Jan",
            "replies": ["Actually we need it by 1 Jan"],
            "previous": p1,
        },
    ).json()
    assert any(ch["topic"] == "deadline" and ch["type"] == "contradiction" for ch in s1["changes"])

    # Scenario 2: page count contradiction
    p2 = client.post("/analyze", json={"request_text": "Build a 3-page website"}).json()
    s2 = client.post(
        "/analyze",
        json={
            "request_text": "Build a 3-page website",
            "replies": ["We now want 5 pages"],
            "previous": p2,
        },
    ).json()
    assert any(ch["topic"] == "pages" and ch["type"] == "contradiction" for ch in s2["changes"])

    # Scenario 3: excluded payments later requested -> contradiction
    p3 = client.post("/analyze", json={"request_text": "Build a website. No online payments"}).json()
    s3 = client.post(
        "/analyze",
        json={
            "request_text": "Build a website. No online payments",
            "replies": ["Please add a checkout"],
            "previous": p3,
        },
    ).json()
    assert any(ch["topic"] == "payments" and ch["type"] == "contradiction" for ch in s3["changes"])
