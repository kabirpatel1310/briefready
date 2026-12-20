"""Tests for quote validation, offsets, fuzzy snapping, and code overrides."""

from app.validator import validate_claims


def test_exact_match_and_offsets() -> None:
    text = "Build a modern website quickly."
    raw = [
        {"topic": "deliverable", "label": "confirmed", "text": "A website", "quote": "website", "reason": "Named", "confidence": 0.95},
        {"topic": "style", "label": "confirmed", "text": "Modern", "quote": "modern", "reason": "Style", "confidence": 0.9},
        {"topic": "deadline", "label": "unclear", "text": "Quickly", "quote": "quickly", "reason": "Timing", "confidence": 0.9},
    ]
    claims, excluded, warnings = validate_claims(text, raw)
    assert excluded == []
    assert warnings == []
    assert len(claims) == 3
    for claim in claims:
        assert text[claim.start : claim.end] == claim.quote
    # "modern" was proposed as confirmed by LLM, must be downgraded to unclear
    style_claim = next(c for c in claims if c.topic == "style")
    assert style_claim.label == "unclear"


def test_crlf_and_unicode_offsets_stay_exact() -> None:
    text = "Need a website.\r\nBudget: ₹30,000.\r\nIdeally launch January 15."
    raw = [
        {"topic": "deliverable", "label": "confirmed", "text": "Website", "quote": "website", "reason": "Named", "confidence": 0.95},
        {"topic": "budget", "label": "confirmed", "text": "Budget ₹30,000", "quote": "₹30,000", "reason": "Amount", "confidence": 0.95},
        {"topic": "deadline", "label": "confirmed", "text": "Launch Jan 15", "quote": "January 15", "reason": "Date", "confidence": 0.9},
    ]
    claims, _excl, _warn = validate_claims(text, raw)
    for claim in claims:
        assert text[claim.start : claim.end] == claim.quote
    deadline = next(c for c in claims if c.topic == "deadline")
    assert deadline.label == "unclear"


def test_curly_quotes_and_fuzzy_snap() -> None:
    text = "Build a “3-page” website for our bakery."
    raw = [
        {"topic": "pages", "label": "confirmed", "text": "3 pages", "quote": '"3-page"', "reason": "Count", "confidence": 0.95},
        {"topic": "deliverable", "label": "confirmed", "text": "Website", "quote": "websit", "reason": "Fuzzy", "confidence": 0.95},
    ]
    claims, _excl, _warn = validate_claims(text, raw)
    assert len(claims) == 2
    for claim in claims:
        assert text[claim.start : claim.end] == claim.quote
    deliverable = next(c for c in claims if c.topic == "deliverable")
    assert deliverable.quote == "website"
    assert deliverable.confidence <= 0.78


def test_ungrounded_quote_is_dropped_with_warning() -> None:
    text = "Build a website."
    raw = [
        {"topic": "budget", "label": "confirmed", "text": "Budget is $5000", "quote": "$5000", "reason": "Invented", "confidence": 0.95},
    ]
    claims, excluded, warnings = validate_claims(text, raw)
    assert claims == []
    assert excluded == []
    assert len(warnings) == 1
    assert "budget" in warnings[0]


def test_hedge_and_negation_overrides() -> None:
    text = "Website without login. Maybe add a checkout."
    raw = [
        {"topic": "deliverable", "label": "confirmed", "text": "Website", "quote": "Website", "reason": "Deliverable", "confidence": 0.95},
        {"topic": "accounts", "label": "confirmed", "text": "Login", "quote": "login", "reason": "Mentioned", "confidence": 0.9},
        {"topic": "payments", "label": "confirmed", "text": "Checkout", "quote": "checkout", "reason": "Mentioned", "confidence": 0.9},
    ]
    claims, excluded, _warnings = validate_claims(text, raw)
    assert [c.topic for c in claims] == ["deliverable", "payments"]
    assert claims[0].label == "confirmed"
    assert claims[1].label == "unclear"
    assert [e.topic for e in excluded] == ["accounts"]
    assert excluded[0].label == "excluded"


def test_no_overlapping_spans() -> None:
    text = "Build a modern website."
    raw = [
        {"topic": "style", "label": "unclear", "text": "Modern website", "quote": "modern website", "reason": "Style", "confidence": 0.8},
        {"topic": "deliverable", "label": "confirmed", "text": "Website", "quote": "website", "reason": "Deliverable", "confidence": 0.95},
    ]
    claims, _excl, _warn = validate_claims(text, raw)
    assert len(claims) == 1 or claims[0].end <= claims[1].start
