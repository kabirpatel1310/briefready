"""Tests for missing topic detection, completeness, and deterministic brief builder."""

from pathlib import Path

from app.brief import build_brief
from app.missing import compute_completeness, detect_request_type, find_missing_topics
from app.models import Claim


def test_brief_never_imports_llm() -> None:
    brief_source = Path(__file__).resolve().parents[1] / "app" / "brief.py"
    text = brief_source.read_text(encoding="utf-8")
    assert "llm_client" not in text
    assert "openai" not in text


def test_unclear_claim_shows_to_be_confirmed_in_brief() -> None:
    unclear = Claim(
        id="c1",
        topic="payments",
        label="unclear",
        text="Checkout might be added",
        quote="Maybe add a checkout",
        start=0,
        end=20,
        reason="Hedged",
        confidence=0.9,
    )
    brief = build_brief("website", [unclear], [])
    assert brief.checklist == []
    assert all(field.value == "To be confirmed" for field in brief.fields)
    assert len(brief.needs_clarification) == 1
    assert brief.needs_clarification[0].topic == "payments"


def test_vague_website_completeness_and_missing() -> None:
    text = "Build a modern website quickly."
    claims = [
        Claim(id="c1", topic="deliverable", label="confirmed", text="A website", quote="website", start=15, end=22, reason="Named", confidence=0.95),
        Claim(id="c2", topic="style", label="unclear", text="Modern", quote="modern", start=8, end=14, reason="Vague", confidence=0.9),
        Claim(id="c3", topic="deadline", label="unclear", text="Quickly", quote="quickly", start=23, end=30, reason="Vague", confidence=0.9),
    ]
    req_type = detect_request_type(text, claims)
    assert req_type == "website"
    comp = compute_completeness(req_type, claims)
    assert comp.stated == 1
    assert comp.total == 10
    missing = find_missing_topics(req_type, claims, [])
    missing_topics = {m.topic for m in missing}
    assert {"goal", "pages", "budget"}.issubset(missing_topics)
    assert "deliverable" not in missing_topics
    assert "style" not in missing_topics
