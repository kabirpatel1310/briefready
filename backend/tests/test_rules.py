"""Tests for rules, hedge detection, negation patterns, and vague term scanning."""

from app.rules import has_hedge, has_negation, is_only_vague_term, scan_vague_terms


def test_hedge_detection_examples() -> None:
    assert has_hedge("Maybe add a checkout.") is True
    assert has_hedge("Budget might be ₹25,000.") is True
    assert has_hedge("Ideally launch by 15 January.") is True
    assert has_hedge("Not sure how many pages.") is True
    assert has_hedge("We could include a blog later.") is True
    # Polite opener should not count as a hedge on the deliverable
    assert has_hedge("Could you redesign our logo?") is False


def test_negation_detection_examples() -> None:
    assert has_negation("No online payments.") is True
    assert has_negation("We do not need user accounts.") is True
    assert has_negation("Do not integrate with Salesforce.") is True
    assert has_negation("Website without login.") is True
    assert has_negation("Skip blog for now.") is True
    assert has_negation("Admin portal is out of scope.") is True
    # "Not sure" is a hedge, not a negation
    assert has_negation("Not sure how many pages.") is False


def test_vague_terms_offsets() -> None:
    text = "Build a modern website quickly."
    vague = scan_vague_terms(text)
    assert [(v.term, v.start, v.end) for v in vague] == [
        ("modern", 8, 14),
        ("quickly", 23, 30),
    ]
    assert all(text[v.start : v.end] == v.term for v in vague)
    assert is_only_vague_term("modern") is True
    assert is_only_vague_term("3-page") is False
