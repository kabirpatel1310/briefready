"""Tests for dependency-aware question ranking (Improvement 2)."""

from app.missing import find_missing_topics
from app.models import Claim
from app.priority import score_topic_priority
from app.questions import build_questions


def test_goal_ranks_above_style_on_vague_website() -> None:
    claims = [
        Claim(id="c1", topic="deliverable", label="confirmed", text="Website", quote="website", start=15, end=22, reason="Named", confidence=0.95),
        Claim(id="c2", topic="style", label="unclear", text="Modern", quote="modern", start=8, end=14, reason="Vague", confidence=0.9),
        Claim(id="c3", topic="deadline", label="unclear", text="Quickly", quote="quickly", start=23, end=30, reason="Vague", confidence=0.9),
    ]
    missing = find_missing_topics("website", claims, [])
    questions = build_questions(claims, missing)
    assert len(questions) == 9
    topics = [q.topic for q in questions]
    assert topics[0] == "goal"
    assert score_topic_priority("goal") > score_topic_priority("style")
    if "style" in topics:
        assert topics.index("goal") < topics.index("style")
    assert [q.priority for q in questions] == list(range(1, len(questions) + 1))
    assert questions[0].blocks
    assert questions[0].scope_impact
