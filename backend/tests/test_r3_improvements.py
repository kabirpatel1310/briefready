"""Tests covering Round 3 Playbook T1-T14, Improvements 1-3, failover, security headers, and detailed question filtering."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import time
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app import main
from app.deps.graph import MAX_GRAPH_NODES
from app.deps.schema import KnowledgeBase, load_knowledge_base
from app.history.keys import canonical_item_key, normalise_value
from app.history.models import HistoryMessage, Requirement, ResolutionItem, Snapshot
from app.llm_client import LLMUnavailable, call_json_with_meta, reset_llm_runtime_state
from app.shares.store import set_clock_for_tests

client = TestClient(main.app)


@pytest.fixture(autouse=True)
def _isolate_r3(monkeypatch: pytest.MonkeyPatch, tmp_path: Path):
    main.response_cache.clear()
    main.limiter.enabled = False
    reset_llm_runtime_state()
    set_clock_for_tests(None)
    monkeypatch.setenv("VERIFY", "false")
    monkeypatch.setenv("SHARES_DB_PATH", str(tmp_path / "test_shares.db"))
    monkeypatch.delenv("ENABLE_ACCOUNTS", raising=False)
    monkeypatch.delenv("ENABLE_RESPONSE_CACHE", raising=False)
    yield
    set_clock_for_tests(None)
    reset_llm_runtime_state()
    main.response_cache.clear()


def _offline(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(main, "call_json", lambda *_a, **_kw: (_ for _ in ()).throw(LLMUnavailable("offline")))


def test_version_endpoint_and_security_headers(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("RENDER_GIT_COMMIT", "abc1234deadbeef")
    monkeypatch.setenv("LLM_PROVIDER", "groq")
    monkeypatch.setenv("LLM_API_KEY", "secret-should-not-leak")
    monkeypatch.setenv("LLM_MODEL", "llama-3.1-8b-instant")

    res = client.get("/version")
    assert res.status_code == 200
    body = res.json()
    assert body["git_sha"] == "abc1234deadbeef"
    assert body["provider"] == "groq"
    assert body["model"] == "llama-3.1-8b-instant"
    assert body["llm_configured"] is True
    assert body["shares"] is True
    assert body["accounts_enabled"] is False
    assert "secret-should-not-leak" not in res.text

    # T3 security headers
    assert res.headers["x-content-type-options"] == "nosniff"
    assert res.headers["referrer-policy"] == "no-referrer"
    assert res.headers["cache-control"] == "no-store"


def test_multi_provider_failover_circuit_breaker_and_daily_quota(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_PROVIDERS", "groq,gemini")
    monkeypatch.setenv("LLM_GROQ_API_KEY", "g-key")
    monkeypatch.setenv("LLM_GEMINI_API_KEY", "gem-key")

    class _Resp:
        def __init__(self, payload: dict[str, Any]):
            msg = type("Msg", (), {"content": json.dumps(payload)})()
            self.choices = [type("Choice", (), {"message": msg})()]

    class _FailCompletions:
        def __init__(self, calls_counter: list[int]):
            self.calls = calls_counter

        def create(self, **_kw):
            self.calls[0] += 1
            raise RuntimeError("primary 429")

    class _OkCompletions:
        def create(self, **_kw):
            return _Resp({"claims": [{"topic": "deliverable", "label": "confirmed", "text": "Website", "quote": "website", "reason": "Named", "confidence": 0.95}]})

    fail_count = [0]
    groq_client = type("Cli", (), {"chat": type("C", (), {"completions": _FailCompletions(fail_count)})()})()
    gem_client = type("Cli", (), {"chat": type("C", (), {"completions": _OkCompletions()})()})()

    # Failover succeeds via gemini
    data, used_backup = call_json_with_meta("sys", "usr", clients={"groq": groq_client, "gemini": gem_client})
    assert data["claims"][0]["topic"] == "deliverable"
    assert used_backup == "gemini"

    # Trigger circuit breaker threshold (3 failures -> breaker opens and skips primary without calling it)
    call_json_with_meta("sys", "usr", clients={"groq": groq_client, "gemini": gem_client})
    call_json_with_meta("sys", "usr", clients={"groq": groq_client, "gemini": gem_client})
    calls_at_trip = fail_count[0]
    call_json_with_meta("sys", "usr", clients={"groq": groq_client, "gemini": gem_client})
    assert fail_count[0] == calls_at_trip  # groq skipped because breaker is open

    # All providers fail -> LLMUnavailable cleanly
    with pytest.raises(LLMUnavailable):
        call_json_with_meta("sys", "usr", clients={"groq": groq_client, "gemini": groq_client})

    # Daily quota protection + X-Eval-Token bypass
    reset_llm_runtime_state()
    monkeypatch.setenv("DAILY_LLM_QUOTA", "1")
    monkeypatch.setenv("EVAL_ACCESS_TOKEN", "judge-eval-secret")
    monkeypatch.setattr(main, "call_json", main._DEFAULT_CALL_JSON)

    class _DirectProvider:
        def __init__(self):
            self.chat = type("C", (), {"completions": _OkCompletions()})()

    monkeypatch.setattr("app.llm_client._get_shared_client", lambda *_a: _DirectProvider())
    r_first = client.post("/analyze", json={"request_text": "Build a website."})
    assert r_first.status_code == 200 and r_first.json()["mode"] == "llm"

    r_second = client.post("/analyze", json={"request_text": "Build a landing page."})
    assert r_second.status_code == 200 and r_second.json()["mode"] == "rules_only"

    r_judge = client.post(
        "/analyze",
        headers={"X-Eval-Token": "judge-eval-secret"},
        json={"request_text": "Build a portfolio site."},
    )
    assert r_judge.status_code == 200 and r_judge.json()["mode"] == "llm"


def test_detailed_request_confirms_hosting_and_skips_redundant_questions(monkeypatch: pytest.MonkeyPatch) -> None:
    _offline(monkeypatch)
    text = "Build a 3-page bakery website, budget ₹20,000, launch by 1 March, host it ourselves, no online payments needed"
    res = client.post("/analyze", json={"request_text": text}).json()
    confirmed = {c["topic"] for c in res["claims"] if c["label"] == "confirmed"}
    assert {"deliverable", "pages", "budget", "deadline", "hosting"}.issubset(confirmed)
    assert any(e["topic"] == "payments" for e in res["excluded"])

    asked_topics = {q["topic"] for q in res["questions"]}
    for already_known in ("deliverable", "pages", "budget", "deadline", "hosting", "payments"):
        assert already_known not in asked_topics


def test_history_keys_diff_scenario_v1_and_apply_resolutions() -> None:
    assert canonical_item_key("pages", "3-page") == "pages"
    assert normalise_value("pages", "three pages") == normalise_value("pages", "3-page") == "3"
    assert normalise_value("budget", "Rs 20,000") == normalise_value("budget", "Rs 20k") == "INR:20000"
    assert normalise_value("budget", "₹20,000") != normalise_value("budget", "$20,000")

    v1 = Snapshot(
        version_id="v1",
        number=1,
        messages=[
            HistoryMessage(
                id="m1",
                text="Build a 3-page website for my bakery. Launch on 15 Jan. No online payments. Contact page included.",
            )
        ],
        requirements=[
            Requirement(key="deliverable", topic="deliverable", label="confirmed", value="website", quote="website", source_message="m1", start=16, end=23),
            Requirement(key="pages", topic="pages", label="confirmed", value="3-page", quote="3-page", source_message="m1", start=8, end=14),
            Requirement(key="deadline", topic="deadline", label="confirmed", value="15 Jan", quote="15 Jan", source_message="m1", start=50, end=56),
            Requirement(key="payments", topic="payments", label="excluded", value="No online payments", quote="No online payments", source_message="m1", start=58, end=76),
            Requirement(key="features:contact page", topic="features", label="confirmed", value="Contact page", quote="Contact page", source_message="m1", start=78, end=90),
        ],
        brief={"fields": [{"name": "Pages", "value": "3-page"}, {"name": "Deadline", "value": "15 Jan"}]},
    )

    v3 = Snapshot(
        version_id="v3",
        number=3,
        messages=[
            *v1.messages,
            HistoryMessage(id="m2", text="Actually make it 5 pages and we want online ordering with card payments. Launch on 1 Jan."),
            HistoryMessage(id="m3", text="Drop the contact page. Budget is Rs 40,000. Maybe add a blog."),
        ],
        requirements=[
            Requirement(key="deliverable", topic="deliverable", label="confirmed", value="website", quote="website", source_message="m1", start=16, end=23),
            Requirement(key="pages", topic="pages", label="confirmed", value="5 pages", quote="5 pages", source_message="m2", start=17, end=24),
            Requirement(key="deadline", topic="deadline", label="confirmed", value="1 Jan", quote="1 Jan", source_message="m2", start=84, end=89),
            Requirement(key="payments", topic="payments", label="confirmed", value="card payments", quote="card payments", source_message="m2", start=59, end=72),
            Requirement(key="budget", topic="budget", label="confirmed", value="Rs 40,000", quote="Rs 40,000", source_message="m3", start=33, end=42),
            Requirement(key="features:blog", topic="features", label="unclear", value="Maybe add a blog", quote="Maybe add a blog", source_message="m3", start=44, end=60),
        ],
        brief={"fields": [{"name": "Pages", "value": "5 pages"}, {"name": "Deadline", "value": "1 Jan"}]},
    )

    diff_res = client.post("/history/diff", json={"before": v1.model_dump(), "after": v3.model_dump()})
    assert diff_res.status_code == 200
    diff = diff_res.json()
    by_key = {e["key"]: e for e in diff["entries"]}
    assert by_key["pages"]["change_type"] == "conflicting"
    assert by_key["deadline"]["change_type"] == "conflicting"
    assert by_key["payments"]["change_type"] == "conflicting"
    assert by_key["features:contact page"]["change_type"] == "removed"
    assert by_key["budget"]["change_type"] == "added"
    assert by_key["features:blog"]["change_type"] == "added"
    assert by_key["deliverable"]["change_type"] == "unchanged"
    assert set(diff["blocking"]) == {"pages", "deadline", "payments"}
    assert by_key["pages"]["impact"]["affects"]

    # Apply resolution (custom value must NOT be marked as source-backed quote)
    apply_res = client.post(
        "/history/apply",
        json={
            "after": v3.model_dump(),
            "resolutions": [
                ResolutionItem(key="pages", choice="custom", value="4 custom pages").model_dump(),
                ResolutionItem(key="deadline", choice="keep_old", value="15 Jan").model_dump(),
                ResolutionItem(key="payments", choice="keep_old", value="No online payments").model_dump(),
            ],
        },
    )
    assert apply_res.status_code == 200
    updated_snap = apply_res.json()["snapshot"]
    pages_req = next(r for r in updated_snap["requirements"] if r["key"] == "pages")
    assert pages_req["user_edited"] is True
    assert pages_req["quote"] is None
    pages_field = next(f for f in updated_snap["brief"]["fields"] if f["name"] == "Pages")
    assert pages_field["value"] == "4 custom pages"
    assert pages_field["quote"] is None


def test_knowledge_validation_dependency_graph_critical_path_risks_and_impact(monkeypatch: pytest.MonkeyPatch) -> None:
    kb = load_knowledge_base()
    assert len(kb.items) >= 35
    with pytest.raises(ValueError, match="Dangling"):
        KnowledgeBase.model_validate({"items": [{"id": "x", "label": "X", "kind": "feature", "requires": ["missing_id"]}]})

    _offline(monkeypatch)
    d1 = "We need an app for iOS and Android with user login, online payments and an admin panel. Launch in 2 weeks. Budget not decided."
    t0 = time.perf_counter()
    res = client.post("/analyze", json={"request_text": d1})
    elapsed_ms = (time.perf_counter() - t0) * 1000
    assert res.status_code == 200
    assert elapsed_ms < 500.0
    data = res.json()

    graph = data["dependency_graph"]
    assert graph is not None and len(graph["nodes"]) <= MAX_GRAPH_NODES
    implied = {n["id"]: n for n in graph["nodes"] if n["state"] == "implied"}
    assert {"user_database", "payment_provider", "app_store_accounts"}.issubset(implied.keys())
    assert all(node["implied_by"] and node["implied_by"] in d1 for node in implied.values())
    assert all(edge["from"] for edge in graph["edges"])

    # Implied nodes NEVER leak into brief or checklist
    checklist_items = {c["item"].lower() for c in data["brief"]["checklist"]}
    assert "user database" not in checklist_items and "payment provider" not in checklist_items

    assert data["critical_path"]
    assert data["risks"]
    assert all(q["blocks"] is not None and q["impact"] and q["explanation"] for q in data["questions"])

    # POST /impact for pages 3 -> 5
    imp = client.post(
        "/impact",
        json={"requirements": [], "change": {"topic": "pages", "from": "3", "to": "5"}},
    )
    assert imp.status_code == 200
    affected = {a["topic"] for a in imp.json()["affects"]}
    assert {"content", "budget", "deadline"}.issubset(affected)


def test_share_store_redaction_expiry_revoke_supersede_and_review() -> None:
    fixed_now = datetime(2026, 12, 27, 12, 0, 0, tzinfo=timezone.utc)
    set_clock_for_tests(lambda: fixed_now)

    snap = Snapshot(
        version_id="v3",
        number=3,
        status="approved",
        messages=[HistoryMessage(id="m1", text="Confidential client raw text.")],
        requirements=[
            Requirement(key="deliverable", topic="deliverable", label="confirmed", value="website", quote="website", source_message="m1", start=0, end=7),
            Requirement(key="budget", topic="budget", label="confirmed", value="₹20,000", quote="₹20,000", source_message="m1", start=8, end=15),
        ],
        brief={
            "title": "Website project brief",
            "fields": [
                {"name": "Deliverable", "value": "website", "status": "confirmed", "quote": "website"},
                {"name": "Budget", "value": "₹20,000", "status": "confirmed", "quote": "₹20,000"},
            ],
            "checklist": [{"item": "Website", "status": "confirmed"}],
            "exclusions": [{"topic": "payments", "text": "No payments", "quote": "No payments", "status": "excluded"}],
            "needs_clarification": [],
        },
    )

    created = client.post(
        "/shares",
        json={
            "snapshot": snap.model_dump(),
            "version_label": "v3",
            "status": "approved",
            "visibility": {
                "evidence_quotes": True,
                "original_wording": False,
                "open_questions": True,
                "exclusions": True,
                "change_history": False,
                "hidden_fields": ["Budget"],
            },
            "expires_in": "1h",
            "label": "Bakery Brief",
        },
    )
    assert created.status_code == 200
    assert created.headers.get("x-robots-tag") == "noindex"
    c_body = created.json()
    tok = c_body["token"]
    mtok = c_body["manage_token"]
    assert len(tok) >= 32

    # Fetch enforces server-side visibility redaction (no Budget, no original messages)
    fetched = client.get(f"/shares/{tok}")
    assert fetched.status_code == 200
    f_body = fetched.json()
    assert f_body["snapshot"]["messages"] == []
    assert all(f["name"] != "Budget" for f in f_body["snapshot"]["brief"]["fields"])
    assert "Confidential client raw text" not in fetched.text
    assert "₹20,000" not in fetched.text

    # Client review + sanitization
    rev = client.post(
        f"/shares/{tok}/review",
        json={
            "decision": "approve",
            "name": "Priya\x00",
            "comments": [{"item": "Deliverable", "text": "Looks <script>good</script>"}],
        },
    )
    assert rev.status_code == 200
    assert rev.json()["state"] == "approved"
    assert rev.json()["name"] == "Priya"

    # Lookup owner shares with manage_token
    look = client.post("/shares/lookup", json={"manage_tokens": [mtok]})
    assert look.status_code == 200 and look.json()[0]["view_count"] == 1
    assert look.json()[0]["review"]["state"] == "approved"

    # Invalid manage token -> 403
    bad_revoke = client.post(f"/shares/{c_body['share_id']}/revoke", headers={"X-Manage-Token": "wrong"})
    assert bad_revoke.status_code == 403

    # Unknown token -> 404
    assert client.get("/shares/does-not-exist-token-123456").status_code == 404

    # Revoke deletes stored snapshot & subsequent fetch returns generic 410
    revoked = client.post(f"/shares/{c_body['share_id']}/revoke", headers={"X-Manage-Token": mtok})
    assert revoked.status_code == 200
    revoked_fetch = client.get(f"/shares/{tok}")
    assert revoked_fetch.status_code == 410

    # Expiry check with frozen clock (same 410 safe error as revoked)
    created2 = client.post(
        "/shares",
        json={"snapshot": snap.model_dump(), "version_label": "v4", "expires_in": "1h"},
    ).json()
    set_clock_for_tests(lambda: fixed_now + timedelta(hours=2))
    expired_fetch = client.get(f"/shares/{created2['token']}")
    assert expired_fetch.status_code == 410
    assert expired_fetch.json() == revoked_fetch.json()


def _graph_has_cycle(graph: dict[str, Any]) -> bool:
    adj: dict[str, list[str]] = {}
    for edge in graph.get("edges", []):
        adj.setdefault(edge["from"], []).append(edge["to"])
    state: dict[str, int] = {}

    def dfs(node: str) -> bool:
        state[node] = 1
        for nxt in adj.get(node, []):
            st = state.get(nxt, 0)
            if st == 1 or (st == 0 and dfs(nxt)):
                return True
        state[node] = 2
        return False

    return any(state.get(n["id"], 0) == 0 and dfs(n["id"]) for n in graph.get("nodes", []))


def test_dependency_graph_is_always_acyclic(monkeypatch: pytest.MonkeyPatch) -> None:
    _offline(monkeypatch)
    prompts = [
        "Build a website.",
        "Build a 3-page bakery website with a contact form. No online payments. Launch on 15 January 2027.",
        "Build an app with maps and an external API. Deadline is flexible.",
        "We need an Android and iOS app with user login, online payments, admin dashboard, real-time chat, and hosting on AWS. Budget is ₹50,000.",
    ]
    for prompt in prompts:
        res = client.post("/analyze", json={"request_text": prompt})
        assert res.status_code == 200
        graph = res.json()["dependency_graph"]
        assert graph is not None
        assert not _graph_has_cycle(graph), f"Unexpected dependency cycle for: {prompt!r}"


def test_groq_model_fallback_and_safe_version_diagnostics(monkeypatch: pytest.MonkeyPatch) -> None:
    reset_llm_runtime_state()
    monkeypatch.setenv("LLM_PROVIDER", "groq")
    monkeypatch.setenv("LLM_PROVIDERS", "groq")
    monkeypatch.setenv("LLM_API_KEY", '"gsk_test_quoted_key_12345"')
    monkeypatch.setenv("LLM_MODEL", "llama-3.3-70b-versatile")
    monkeypatch.setattr(main, "call_json", main._DEFAULT_CALL_JSON)

    class _RateLimitErr(RuntimeError):
        status_code = 429

    class _Completions:
        def __init__(self) -> None:
            self.models: list[str] = []

        def create(self, **kwargs):
            self.models.append(kwargs["model"])
            if kwargs["model"] == "llama-3.3-70b-versatile":
                raise _RateLimitErr("rate limit")
            msg = type("Msg", (), {"content": json.dumps({"claims": [{"topic": "deliverable", "label": "confirmed", "text": "Website", "quote": "website", "reason": "Named", "confidence": 0.95}]})})()
            return type("R", (), {"choices": [type("C", (), {"message": msg})()]})()

    comp = _Completions()
    cli = type("Cli", (), {"chat": type("C", (), {"completions": comp})()})()
    monkeypatch.setattr("app.llm_client._get_shared_client", lambda *_a: cli)

    # First verify 429 on llama-3.3-70b-versatile auto-recovers via llama-3.1-8b-instant
    res = client.post("/analyze", json={"request_text": "Build a website."})
    assert res.status_code == 200
    assert res.json()["mode"] == "llm"
    assert comp.models == ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"]

    # When both fail, /version surfaces safe error class/status without leaking any API key
    class _FailAll:
        def create(self, **_kw):
            raise _RateLimitErr("quota")

    fail_cli = type("Cli", (), {"chat": type("C", (), {"completions": _FailAll()})()})()
    monkeypatch.setattr("app.llm_client._get_shared_client", lambda *_a: fail_cli)
    res_fail = client.post("/analyze", json={"request_text": "Build a portfolio site."})
    assert res_fail.status_code == 200
    assert res_fail.json()["mode"] == "rules_only"

    ver = client.get("/version").json()
    assert ver["provider"] == "groq"
    assert ver["model"] == "llama-3.3-70b-versatile"
    assert "429" in (ver["last_error"] or "")
    assert "gsk_test_quoted_key_12345" not in json.dumps(ver)
