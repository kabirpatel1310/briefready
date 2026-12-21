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
        {"topic": "payments", "label": "confirmed", "text": "Checkout", "quote": "add a checkout", "reason": "Mentioned", "confidence": 0.9},
    ]
    claims, excluded, _warnings = validate_claims(text, raw)
    assert [c.topic for c in claims] == ["deliverable", "payments"]
    assert claims[0].label == "confirmed"
    assert claims[1].label == "unclear"
    assert claims[1].quote == "Maybe add a checkout"
    assert [e.topic for e in excluded] == ["accounts"]
    assert excluded[0].label == "excluded"
    assert excluded[0].quote == "without login"


def test_task_a_hedge_negation_left_extension_and_boundaries() -> None:
    # 1. "Maybe add a checkout." -> unclear, quote starts with "Maybe"
    t1 = "Maybe add a checkout."
    c1, e1, _ = validate_claims(
        t1,
        [{"topic": "payments", "label": "unclear", "text": "Checkout", "quote": "add a checkout", "reason": "Hedged", "confidence": 0.9}],
    )
    assert e1 == []
    assert len(c1) == 1
    assert c1[0].label == "unclear"
    assert c1[0].quote.startswith("Maybe")
    assert c1[0].quote == "Maybe add a checkout"
    assert t1[c1[0].start : c1[0].end] == c1[0].quote

    # 2. "No online payments." -> excluded, quote starts with "No"
    t2 = "No online payments."
    c2, e2, _ = validate_claims(
        t2,
        [{"topic": "payments", "label": "excluded", "text": "Payments", "quote": "online payments", "reason": "Excluded", "confidence": 0.9}],
    )
    assert c2 == []
    assert len(e2) == 1
    assert e2[0].label == "excluded"
    assert e2[0].quote.startswith("No")
    assert e2[0].quote == "No online payments"
    assert t2[e2[0].start : e2[0].end] == e2[0].quote

    # 3. Never extend across sentence boundary
    t3 = "Maybe we need a logo. Build a website."
    c3, _e3, _ = validate_claims(
        t3,
        [{"topic": "deliverable", "label": "confirmed", "text": "Website", "quote": "website", "reason": "Named", "confidence": 0.95}],
    )
    assert len(c3) == 1
    assert c3[0].label == "confirmed"
    assert c3[0].quote == "website"
    assert t3[c3[0].start : c3[0].end] == "website"

    # 4. "No blog, but add a contact form and a gallery."
    t4 = "No blog, but add a contact form and a gallery."
    c4, e4, _ = validate_claims(
        t4,
        [
            {"topic": "features", "label": "confirmed", "text": "Blog", "quote": "blog", "reason": "Mentioned", "confidence": 0.9},
            {"topic": "features", "label": "confirmed", "text": "Contact form", "quote": "contact form", "reason": "Named", "confidence": 0.95},
            {"topic": "features", "label": "confirmed", "text": "Gallery", "quote": "gallery", "reason": "Named", "confidence": 0.95},
        ],
    )
    assert [e.quote for e in e4] == ["No blog"]
    assert all(c.label == "confirmed" for c in c4)
    assert all("No" not in c.quote for c in c4)
    for item in c4 + e4:
        assert t4[item.start : item.end] == item.quote

    # 5. "No budget constraints" must NOT turn budget into excluded
    t5 = "Build a website. No budget constraints."
    c5, e5, _ = validate_claims(
        t5,
        [
            {"topic": "deliverable", "label": "confirmed", "text": "Website", "quote": "website", "reason": "Named", "confidence": 0.95},
            {"topic": "budget", "label": "unclear", "text": "No fixed budget", "quote": "No budget constraints", "reason": "Open budget", "confidence": 0.85},
        ],
    )
    assert e5 == []
    budget_claim = next(c for c in c5 if c.topic == "budget")
    assert budget_claim.label != "excluded"
    assert t5[budget_claim.start : budget_claim.end] == budget_claim.quote

    # 6. Emoji earlier in the text does not break offsets
    t6 = "🎨✨ Maybe add a checkout. 🚀 No online payments."
    c6, e6, _ = validate_claims(
        t6,
        [
            {"topic": "payments", "label": "confirmed", "text": "Checkout", "quote": "add a checkout", "reason": "Mentioned", "confidence": 0.9},
            {"topic": "features", "label": "confirmed", "text": "Online payments", "quote": "online payments", "reason": "Mentioned", "confidence": 0.9},
        ],
    )
    for item in c6 + e6:
        assert t6[item.start : item.end] == item.quote
    assert c6[0].quote == "Maybe add a checkout"
    assert e6[0].quote == "No online payments"


def test_no_overlapping_spans() -> None:
    text = "Build a modern website."
    raw = [
        {"topic": "style", "label": "unclear", "text": "Modern website", "quote": "modern website", "reason": "Style", "confidence": 0.8},
        {"topic": "deliverable", "label": "confirmed", "text": "Website", "quote": "website", "reason": "Deliverable", "confidence": 0.95},
    ]
    claims, _excl, _warn = validate_claims(text, raw)
    assert len(claims) == 1 or claims[0].end <= claims[1].start
