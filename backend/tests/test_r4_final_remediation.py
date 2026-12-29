"""Final Release Remediation regression suite (NEW-01..NEW-05 + 30+ semantic variants)."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app, limiter

client = TestClient(app)


def _offline(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_PROVIDER", "groq")
    monkeypatch.setenv("LLM_API_KEY", "")
    monkeypatch.setenv("LLM_BASE_URL", "http://127.0.0.1:1/v1")
    monkeypatch.setenv("PYTHON_DOTENV_DISABLED", "1")
    monkeypatch.setenv("ENABLE_RESPONSE_CACHE", "false")
    monkeypatch.setenv("VERIFY", "false")
    limiter.enabled = False


# --- NEW-01: Explicit scope removal ---

def test_new01_explicit_scope_removal_and_variants(monkeypatch: pytest.MonkeyPatch) -> None:
    _offline(monkeypatch)
    # Exact QA reproduction
    r = client.post("/analyze", json={"request_text": "Create a website. Initially we need a blog. Actually, remove the blog."}).json()
    assert any(c["topic"] == "deliverable" and c["label"] == "confirmed" for c in r["claims"])
    assert not any(c["topic"] == "features" and c["label"] == "confirmed" and "blog" in c["quote"].lower() for c in r["claims"])
    assert any(e["topic"] == "features" and "blog" in e["quote"].lower() for e in r["excluded"])
    assert any(ch["topic"] == "features" and ch["type"] == "contradiction" for ch in r["changes"])

    # Drop / cancel / no longer need / not required anymore
    r2 = client.post("/analyze", json={"request_text": "Create a website with a contact form. Actually, drop the gallery and cancel the login feature."}).json()
    assert any(c["topic"] == "features" and c["label"] == "confirmed" and "contact form" in c["quote"].lower() for c in r2["claims"])
    assert any(e["topic"] == "features" and "gallery" in e["quote"].lower() for e in r2["excluded"])
    assert any(e["topic"] == "accounts" and "login" in e["quote"].lower() for e in r2["excluded"])

    # Hinglish removals
    r3 = client.post("/analyze", json={"request_text": "Website banana hai. Blog hata do. Login ab nahi chahiye. Payment feature cancel kar do."}).json()
    assert any(c["topic"] == "deliverable" and c["label"] == "confirmed" for c in r3["claims"])
    assert any(e["topic"] == "features" and "blog" in e["quote"].lower() for e in r3["excluded"])
    assert any(e["topic"] == "accounts" and "login" in e["quote"].lower() for e in r3["excluded"])
    assert any(e["topic"] == "payments" and "payment" in e["quote"].lower() for e in r3["excluded"])

    # Hedged/uncertain removal must NOT silently exclude!
    r4 = client.post("/analyze", json={"request_text": "Build a website with a blog. We might remove the blog later."}).json()
    assert not any(e["topic"] == "features" and "blog" in e["quote"].lower() for e in r4["excluded"])
    assert any(c["topic"] == "features" and c["label"] == "unclear" and "blog" in c["quote"].lower() for c in r4["claims"])


# --- NEW-02: Budget ranges, caps, and formats ---

def test_new02_budget_ranges_preserve_both_bounds(monkeypatch: pytest.MonkeyPatch) -> None:
    _offline(monkeypatch)
    # Exact QA reproduction
    r = client.post("/analyze", json={"request_text": "Build a website with a search bar and a filter. Budget INR 10,000 to 15,000. Deadline 10 March 2027."}).json()
    b_claims = [c for c in r["claims"] if c["topic"] == "budget" and c["label"] == "confirmed"]
    assert b_claims and "10,000" in b_claims[0]["quote"] and "15,000" in b_claims[0]["quote"]
    assert not any(q["topic"] == "budget" for q in r["questions"])
    feat_quotes = {c["quote"].lower() for c in r["claims"] if c["topic"] == "features" and c["label"] == "confirmed"}
    assert "search" in feat_quotes and "filter" in feat_quotes
    assert any(c["topic"] == "deadline" and c["label"] == "confirmed" for c in r["claims"])

    # Representative range variants
    for text, low, high in (
        ("Build a website. Budget ₹10,000–₹15,000.", "10,000", "15,000"),
        ("Build a website. Budget Rs. 10,000 to Rs. 15,000.", "10,000", "15,000"),
        ("Build a website. Budget is between ₹20,000 and ₹30,000.", "20,000", "30,000"),
        ("Build a website. Budget 20k to 30k INR.", "20k", "30k"),
        ("Build a website. Budget 20-30 thousand rupees.", "20", "30"),
        ("Build a website. Budget $500 to $800.", "500", "800"),
    ):
        res = client.post("/analyze", json={"request_text": text}).json()
        bc = [c for c in res["claims"] if c["topic"] == "budget" and c["label"] == "confirmed"]
        assert bc, f"Missing confirmed budget for: {text!r}"
        assert low in bc[0]["quote"].lower() and high in bc[0]["quote"].lower(), (
            f"Range lost bound for {text!r}: got {bc[0]['quote']!r}"
        )


# --- NEW-03: Hinglish spelled-out deadlines ---

def test_new03_hinglish_spelled_out_deadlines(monkeypatch: pytest.MonkeyPatch) -> None:
    _offline(monkeypatch)
    # Exact QA reproduction
    r = client.post("/analyze", json={"request_text": "Website banana hai. Budget 20000 rupees. Deadline ek hafta. Login nahi chahiye."}).json()
    dl = [c for c in r["claims"] if c["topic"] == "deadline" and c["label"] == "confirmed"]
    assert dl and "ek hafta" in dl[0]["quote"].lower()
    assert not any(q["topic"] == "deadline" for q in r["questions"])
    assert any(c["topic"] == "budget" and c["label"] == "confirmed" for c in r["claims"])
    assert any(e["topic"] == "accounts" for e in r["excluded"])

    for text, expected in (
        ("Website banana hai. Ek hafte mein chahiye.", "ek hafte"),
        ("Website banana hai. Do hafte mein ready chahiye.", "do hafte"),
        ("Website banana hai. Teen hafte ke andar chahiye.", "teen hafte"),
        ("App banana hai. Ek mahina tak.", "ek mahina"),
        ("App banana hai. Saat din mein.", "saat din"),
        ("App banana hai. Das din mein.", "das din"),
        ("App banana hai. Pandrah din mein.", "pandrah din"),
        ("Website banana hai. Agle hafte tak.", "agle hafte"),
    ):
        res = client.post("/analyze", json={"request_text": text}).json()
        d = [c for c in res["claims"] if c["topic"] == "deadline" and c["label"] == "confirmed"]
        assert d and expected in d[0]["quote"].lower(), f"Failed Hinglish deadline for {text!r}: got {d}"


# --- NEW-04: FAQ and expanded feature vocabulary ---

def test_new04_faq_and_feature_list_handling(monkeypatch: pytest.MonkeyPatch) -> None:
    _offline(monkeypatch)
    # Exact QA reproduction
    r = client.post("/analyze", json={"request_text": "Build a website with a contact form, gallery and FAQ. Keep payments optional."}).json()
    feat = {c["quote"].lower() for c in r["claims"] if c["topic"] == "features" and c["label"] == "confirmed"}
    assert {"contact form", "gallery", "faq"}.issubset(feat)
    assert any(c["topic"] == "payments" and c["label"] == "unclear" for c in r["claims"])

    # Question about FAQ must NOT confirm FAQ
    rq = client.post("/analyze", json={"request_text": "Build a website. Do we need an FAQ section?"}).json()
    assert not any(c["topic"] == "features" and c["label"] == "confirmed" and "faq" in c["quote"].lower() for c in rq["claims"])

    # Excluded FAQ must be excluded
    rexc = client.post("/analyze", json={"request_text": "Build a website. No FAQ section is needed."}).json()
    assert any(e["topic"] == "features" and "faq" in e["quote"].lower() for e in rexc["excluded"])

    # Additional vocabulary
    rextra = client.post(
        "/analyze",
        json={"request_text": "Build a website with help center, testimonials, newsletter subscription, appointment booking, and downloadable brochure."},
    ).json()
    ef = " ".join(c["quote"].lower() for c in rextra["claims"] if c["topic"] == "features" and c["label"] == "confirmed")
    for kw in ("help center", "testimonials", "newsletter", "appointment booking", "downloadable brochure"):
        assert kw in ef, f"Missing {kw!r} in {ef!r}"


# --- NEW-05: Undecided / unfinalized budget ---

def test_new05_undecided_budget_variants(monkeypatch: pytest.MonkeyPatch) -> None:
    _offline(monkeypatch)
    for text in (
        "Build a website. Budget is not yet decided. Deadline is flexible.",
        "Build a website. Budget hasn't been finalized.",
        "Build a website. Budget is yet to be determined.",
        "Build a website. We'll discuss the budget later.",
        "Build a website. Budget is TBD.",
        "Build a website. Budget abhi decide nahi hua.",
        "Build a website. Budget baad mein batayenge.",
        "Build a website. Abhi budget fix nahi hai.",
    ):
        res = client.post("/analyze", json={"request_text": text}).json()
        bc = [c for c in res["claims"] if c["topic"] == "budget"]
        assert bc and all(c["label"] == "unclear" for c in bc), f"Expected unclear budget for {text!r}: got {bc}"
        assert not any(m["topic"] == "budget" for m in res["missing"]), f"Budget wrongly missing for {text!r}"
        bq = [q["text"] for q in res["questions"] if q["topic"] == "budget"]
        assert bq and "undecided" in bq[0].lower(), f"Expected contextual budget Q for {text!r}: got {bq}"
