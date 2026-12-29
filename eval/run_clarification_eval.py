"""Dedicated 40-case clarification intelligence benchmark runner (local TestClient, offline rules_only)."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

os.environ["LLM_PROVIDER"] = "groq"
os.environ["LLM_API_KEY"] = ""
os.environ["LLM_BASE_URL"] = "http://127.0.0.1:1/v1"
os.environ["PYTHON_DOTENV_DISABLED"] = "1"
os.environ["ENABLE_RESPONSE_CACHE"] = "false"
os.environ["VERIFY"] = "false"

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app, limiter  # noqa: E402
from app.questions import canonical_question_signature  # noqa: E402

# Disable rate limiter strictly for local in-process eval runner (production limit unchanged)
limiter.enabled = False

cases = json.loads((ROOT / "eval" / "clarification_benchmark_40.json").read_text(encoding="utf-8"))
client = TestClient(app)

passed = 0
failures: list[str] = []
suppressed_ok = 0
suppressed_total = 0
retained_ok = 0
retained_total = 0
dup_count = 0
total_qs = 0
deadline_ok = 0
deadline_total = 0
budget_ok = 0
budget_total = 0
excl_ok = 0
excl_total = 0
conflict_ok = 0
conflict_total = 0
ev_ok = 0
ev_total = 0

for case in cases:
    txt = case["input"]
    res = client.post("/analyze", json={"request_text": txt}).json()
    claims = res.get("claims", [])
    excluded = res.get("excluded", [])
    questions = res.get("questions", [])
    changes = res.get("changes", [])

    conf_topics = {c["topic"] for c in claims if c["label"] == "confirmed"}
    unc_topics = {c["topic"] for c in claims if c["label"] == "unclear"}
    excl_topics = {e["topic"] for e in excluded}
    q_topics = {q["topic"] for q in questions}
    has_conflict = any(ch.get("type") == "contradiction" for ch in changes)

    # Check exact evidence offsets on every returned claim & exclusion
    for item in [*claims, *excluded]:
        ev_total += 1
        s, e, q = item.get("start"), item.get("end"), item.get("quote")
        if isinstance(s, int) and isinstance(e, int) and txt[s:e] == q:
            ev_ok += 1

    # Duplicate question check
    sigs = [canonical_question_signature(q["topic"], q.get("resolves", ""), q["text"]) for q in questions]
    total_qs += len(questions)
    dup_count += len(sigs) - len(set(sigs))

    case_errs: list[str] = []

    for t in case["must_confirm"]:
        if t == "deadline":
            deadline_total += 1
            if t in conf_topics:
                deadline_ok += 1
        if t == "budget":
            budget_total += 1
            if t in conf_topics:
                budget_ok += 1
        if t not in conf_topics:
            case_errs.append(f"missing confirmed {t}")

    for t in case["must_unclear"]:
        if t == "deadline":
            deadline_total += 1
            if t in unc_topics:
                deadline_ok += 1
        if t == "budget":
            budget_total += 1
            if t in unc_topics:
                budget_ok += 1
        if t not in unc_topics:
            case_errs.append(f"missing unclear {t}")

    for t in case["must_exclude"]:
        excl_total += 1
        if t in excl_topics:
            excl_ok += 1
        else:
            case_errs.append(f"missing excluded {t}")

    for t in case["must_not_ask"]:
        suppressed_total += 1
        if t not in q_topics:
            suppressed_ok += 1
        else:
            case_errs.append(f"redundant question asked for {t}")

    if case["must_ask_any"]:
        retained_total += 1
        if any(t in q_topics for t in case["must_ask_any"]):
            retained_ok += 1
        else:
            case_errs.append(f"missing necessary question among {case['must_ask_any']}")

    if case.get("expect_conflict") is True:
        conflict_total += 1
        if has_conflict:
            conflict_ok += 1
        else:
            case_errs.append("expected contradiction not detected")
    if case.get("expect_no_conflict") is True:
        conflict_total += 1
        if not has_conflict:
            conflict_ok += 1
        else:
            case_errs.append(f"unexpected contradiction: {changes}")

    if case_errs:
        failures.append(f"{case['id']}: {', '.join(case_errs)}")
    else:
        passed += 1

print(f"Clarification Benchmark: {passed}/{len(cases)} PASS")
print(f"  Already-answered suppression: {suppressed_ok}/{suppressed_total} ({100*suppressed_ok/max(1,suppressed_total):.1f}%)")
print(f"  Necessary question retention: {retained_ok}/{retained_total} ({100*retained_ok/max(1,retained_total):.1f}%)")
print(f"  Duplicate questions:          {dup_count}/{total_qs} ({100*dup_count/max(1,total_qs):.1f}%)")
print(f"  Deadline accuracy:            {deadline_ok}/{deadline_total} ({100*deadline_ok/max(1,deadline_total):.1f}%)")
print(f"  Budget accuracy:              {budget_ok}/{budget_total} ({100*budget_ok/max(1,budget_total):.1f}%)")
print(f"  Exclusion accuracy:           {excl_ok}/{excl_total} ({100*excl_ok/max(1,excl_total):.1f}%)")
print(f"  Conflict detection/precision: {conflict_ok}/{conflict_total} ({100*conflict_ok/max(1,conflict_total):.1f}%)")
print(f"  Exact evidence offset check:  {ev_ok}/{ev_total} ({100*ev_ok/max(1,ev_total):.1f}%)")
if failures:
    print("FAILURES:")
    for f in failures:
        print("  -", f)
    sys.exit(1)
