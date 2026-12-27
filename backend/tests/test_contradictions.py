"""Tests for contradiction detection and change tracking across replies (Improvement 1)."""

from app.contradictions import detect_changes
from app.models import Claim


def test_deadline_contradiction() -> None:
    previous = {
        "claims": [
            {"topic": "deadline", "label": "confirmed", "text": "Launch on 15 Jan", "quote": "15 Jan"}
        ],
        "excluded": [],
        "missing": [],
    }
    reply_claims = [
        Claim(id="c1", topic="deadline", label="confirmed", text="Launch by 1 Jan", quote="1 Jan", start=19, end=24, reason="Date", confidence=0.95)
    ]
    changes = detect_changes(previous, reply_claims, [])
    assert len(changes) == 1
    assert changes[0].topic == "deadline"
    assert changes[0].type == "contradiction"
    assert changes[0].old is not None and changes[0].old.quote == "15 Jan"
    assert changes[0].new.quote == "1 Jan"
    assert changes[0].resolution is None


def test_pages_contradiction() -> None:
    previous = {
        "claims": [
            {"topic": "pages", "label": "confirmed", "text": "3-page website", "quote": "3-page"}
        ],
        "excluded": [],
        "missing": [],
    }
    reply_claims = [
        Claim(id="c1", topic="pages", label="confirmed", text="5 pages", quote="5 pages", start=12, end=19, reason="Pages", confidence=0.95)
    ]
    changes = detect_changes(previous, reply_claims, [])
    assert len(changes) == 1
    assert changes[0].topic == "pages"
    assert changes[0].type == "contradiction"


def test_excluded_then_requested_is_contradiction() -> None:
    previous = {
        "claims": [],
        "excluded": [
            {"topic": "payments", "label": "excluded", "text": "No online payments", "quote": "No online payments"}
        ],
        "missing": [],
    }
    reply_claims = [
        Claim(id="c1", topic="payments", label="confirmed", text="Add checkout", quote="checkout", start=13, end=21, reason="Payments", confidence=0.9)
    ]
    changes = detect_changes(previous, reply_claims, [])
    assert len(changes) == 1
    assert changes[0].topic == "payments"
    assert changes[0].type == "contradiction"
    assert changes[0].old is not None and changes[0].old.quote == "No online payments"


def test_missing_answered_is_update_and_new_topic_is_new_info() -> None:
    previous = {
        "claims": [
            {"topic": "deliverable", "label": "confirmed", "text": "Website", "quote": "website"}
        ],
        "excluded": [],
        "missing": [{"topic": "budget", "importance": "high", "reason": "Not stated"}],
    }
    reply_claims = [
        Claim(id="c1", topic="budget", label="confirmed", text="Budget ₹20,000", quote="₹20,000", start=10, end=17, reason="Budget", confidence=0.95),
        Claim(id="c2", topic="audience", label="confirmed", text="Yoga studio", quote="yoga studio", start=28, end=39, reason="Audience", confidence=0.9),
    ]
    changes = detect_changes(previous, reply_claims, [])
    by_topic = {ch.topic: ch for ch in changes}
    assert by_topic["budget"].type == "update"
    assert by_topic["audience"].type == "new_info"


def test_currency_change_multi_feature_and_malformed_previous() -> None:
    # Currency change (₹20,000 vs $20,000) must flag a contradiction
    prev_currency = {
        "claims": [{"topic": "budget", "label": "confirmed", "text": "₹20,000", "quote": "₹20,000"}],
        "excluded": [],
        "missing": [],
    }
    reply_usd = [
        Claim(id="c1", topic="budget", label="confirmed", text="$20,000", quote="$20,000", start=0, end=7, reason="Budget", confidence=0.95)
    ]
    c_changes = detect_changes(prev_currency, reply_usd, [])
    assert len(c_changes) == 1 and c_changes[0].type == "contradiction"

    # Distinct feature in reply is update/new_info, NOT a contradiction with existing feature
    prev_feat = {
        "claims": [
            {"topic": "features", "label": "confirmed", "text": "Contact form", "quote": "contact form"},
            {"topic": "features", "label": "confirmed", "text": "Gallery", "quote": "gallery"},
        ],
        "excluded": [],
        "missing": [],
    }
    reply_feat = [
        Claim(id="c1", topic="features", label="confirmed", text="Dark mode", quote="dark mode", start=0, end=9, reason="Feature", confidence=0.95)
    ]
    f_changes = detect_changes(prev_feat, reply_feat, [])
    assert len(f_changes) == 1
    assert f_changes[0].type == "update"
    assert f_changes[0].new.quote == "dark mode"

    # Malformed previous payloads must never crash
    for bad_prev in (
        {"claims": "not-a-list", "excluded": 123, "missing": "bad"},
        {"claims": ["bad-item", {"topic": "budget", "label": None, "quote": 999, "text": ["x"]}], "excluded": [None]},
    ):
        assert isinstance(detect_changes(bad_prev, reply_usd, []), list)
