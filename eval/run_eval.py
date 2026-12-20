#!/usr/bin/env python3
"""BriefReady release gate; run from the repo root. Standard library only."""
import argparse
import json
import math
import shutil
import subprocess
import sys
import time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from statistics import mean
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
LABELS = ("confirmed", "unclear", "excluded", "missing")
MODES = ("llm", "rules_only")


def evaluate(case, result):
    """Return label checks, safety failures, and structural failures."""
    issues, malformed, topic_sets = [], [], {label: set() for label in LABELS}
    source = case["input"]
    if not isinstance(result, dict):
        return {}, [], ["response must be a JSON object"]
    for key in ("claims", "excluded", "missing", "questions", "warnings"):
        if not isinstance(result.get(key), list):
            malformed.append(f"{key} must be a list")
    if result.get("mode") not in MODES:
        malformed.append("mode must be llm or rules_only")
    groups = (("claims", ("confirmed", "unclear")),
              ("excluded", ("excluded",)), ("missing", ("missing",)))
    forbidden = set(case["must_not_confirm"])
    for key, permitted in groups:
        items = result.get(key)
        if not isinstance(items, list):
            continue
        for row in items:
            if not isinstance(row, dict):
                malformed.append(f"non-object in {key}")
                continue
            label = "missing" if key == "missing" else row.get("label")
            topic = row.get("topic")
            if label == "confirmed" and isinstance(topic, str) and topic in forbidden:
                issues.append(f"forbidden confirmation: {topic}")
            if label not in permitted or not isinstance(topic, str) or not topic:
                malformed.append(f"invalid label/topic in {key}")
                continue
            topic_sets[label].add(topic)
            if label == "missing":
                continue
            quote, start, end = row.get("quote"), row.get("start"), row.get("end")
            valid = (isinstance(quote, str) and bool(quote.strip())
                     and type(start) is int and type(end) is int
                     and 0 <= start < end <= len(source)
                     and source[start:end] == quote)
            if not valid:
                if label == "confirmed":
                    issues.append(f"confirmed claim has invalid evidence span: {topic}")
                else:
                    malformed.append(f"{label} evidence span is invalid: {topic}")
    brief = result.get("brief")
    if not isinstance(brief, dict):
        malformed.append("brief must be an object")
    else:
        for key in ("fields", "checklist", "exclusions", "needs_clarification"):
            if not isinstance(brief.get(key), list):
                malformed.append(f"brief.{key} must be a list")
        for field in brief.get("fields", []) if isinstance(brief.get("fields"), list) else []:
            if not isinstance(field, dict):
                malformed.append("brief.fields must contain objects")
            elif field.get("status") == "confirmed":
                quote = field.get("quote")
                claims = result.get("claims")
                backed = isinstance(claims, list) and any(
                    isinstance(claim, dict) and claim.get("label") == "confirmed"
                    and claim.get("quote") == quote for claim in claims
                )
                if not isinstance(quote, str) or not quote.strip() or quote not in source or not backed:
                    issues.append("confirmed brief field lacks exact quote or matching confirmed claim")
    checks = {label: (len(set(case["expect_" + label]) & topic_sets[label]),
                      len(set(case["expect_" + label])),
                      sorted(set(case["expect_" + label]) - topic_sets[label])) for label in LABELS}
    return checks, issues, malformed


def fetch(base, case, timeout):
    target = Request(base + "/analyze",
                     data=json.dumps({"request_text": case["input"]}).encode("utf-8"),
                     headers={"Content-Type": "application/json", "Accept": "application/json"},
                     method="POST")
    t0 = time.perf_counter()
    with urlopen(target, timeout=timeout) as response:
        if response.status != 200:
            raise ValueError(f"unexpected HTTP {response.status}")
        result = json.load(response)
    return result, (time.perf_counter() - t0) * 1000


def current_commit():
    proc = subprocess.run(["git", "-C", str(ROOT.parent), "rev-parse", "--short", "HEAD"],
                          text=True, capture_output=True) if shutil.which("git") else None
    return proc.stdout.strip() if proc and proc.returncode == 0 else "not available"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://localhost:8000", help="Trusted BriefReady backend base URL")
    parser.add_argument("--cases", type=Path, default=ROOT / "cases.json")
    parser.add_argument("--out", type=Path, default=ROOT / "results.md")
    parser.add_argument("--target-commit", default="unknown", help="Actual deployed commit, if verified")
    parser.add_argument("--timeout", type=float, default=30)
    parser.add_argument("--interval", type=float, default=4,
                        help="Seconds between requests; default avoids a 20/minute API limit")
    parser.add_argument("--limit", type=int, help="Run only the first N cases for a smoke test")
    parser.add_argument("--strict-labels", action="store_true", help="Also fail for missed label expectations")
    args = parser.parse_args()
    url = urlsplit(args.url)
    if url.scheme not in ("http", "https") or not url.hostname or url.username or url.password or url.query or url.fragment:
        parser.error("provide a trusted http(s) backend base URL, without credentials, query, or fragment")
    if args.interval < 0 or args.timeout <= 0 or (args.limit is not None and args.limit < 1):
        parser.error("invalid interval, timeout or limit")
    cases = json.loads(args.cases.read_text(encoding="utf-8"))
    if args.limit:
        cases = cases[:args.limit]
    if not cases:
        parser.error("no cases selected")
    counters, modes, durations, rows, findings = Counter(), Counter(), [], [], []
    print(f"{'Case':<8} {'Mode':<11} {'ms':>9}  Outcome")
    for idx, case in enumerate(cases):
        case_id = case["id"]
        if idx and args.interval:
            time.sleep(args.interval)
        try:
            result, ms = fetch(args.url.rstrip("/"), case, args.timeout)
            checks, unsafe, malformed = evaluate(case, result)
        except (HTTPError, URLError, OSError, ValueError) as error:
            counters["errors"] += 1
            note = f"HTTP {error.code}" if isinstance(error, HTTPError) else type(error).__name__
            findings.append(f"- {case_id}: request failed ({note})")
            print(f"{case_id:<8} {'-':<11} {'-':>9}  ERROR: {note}")
            rows.append(f"| {case_id} | — | — | Error: {note} |")
            continue
        durations.append(ms)
        raw_mode = result.get("mode") if isinstance(result, dict) else None
        mode = raw_mode if raw_mode in MODES else "invalid"
        modes[mode] += 1
        counters["unsafe"] += len(unsafe)
        counters["malformed"] += len(malformed)
        for label, (hit, total, missed) in checks.items():
            counters[f"{label}_hit"] += hit
            counters[f"{label}_total"] += total
            if missed:
                counters["missed"] += len(missed)
                findings.append(f"- {case_id}: expected {label} for {', '.join(missed)}")
        findings.extend(f"- {case_id}: {note}" for note in [*unsafe, *malformed])
        outcome = ("FAIL safety/schema" if unsafe or malformed else
                   "Label misses" if any(row[2] for row in checks.values()) else "Pass")
        print(f"{case_id:<8} {mode:<11} {ms:9.0f}  {outcome}")
        rows.append(f"| {case_id} | {mode} | {ms:.0f} | {outcome} |")

    def frac(hit, total):
        return f"{hit}/{total} ({hit / total:.1%})" if total else "N/A (0 scored)"

    n = len(durations)
    p95 = sorted(durations)[math.ceil(n * .95) - 1] if n else None
    gate_failed = bool(counters["unsafe"] or counters["malformed"] or counters["errors"]
                       or (args.strict_labels and counters["missed"]))
    reports = ["# BriefReady API evaluation", "",
               f"- UTC run: {datetime.now(timezone.utc).isoformat(timespec='seconds')}",
               f"- Target: {args.url}", f"- Local runner commit: {current_commit()}",
               f"- Target build commit: {args.target_commit}", f"- Cases selected / responded: {len(cases)} / {n}",
               f"- Release gate for these cases: {'FAIL' if gate_failed else 'PASS'}",
               f"- Evidence/scope-gate violations: {counters['unsafe']}",
               f"- Schema/other evidence violations: {counters['malformed']}",
               f"- Request errors: {counters['errors']}",
               f"- Rules-only response rate: {frac(modes['rules_only'], n)}",
               f"- Mean / p95 API latency: {f'{mean(durations):.0f} / {p95:.0f} ms' if n else 'not measured'}",
               "", "## Expected topic recall"]
    for label in LABELS:
        reports.append(f"- {label}: {frac(counters[f'{label}_hit'], counters[f'{label}_total'])}")
    reports.extend(["", "## Cases", "", "| Case | Mode | ms | Outcome |", "|---|---|---:|---|", *rows,
                    "", "## Findings", *(findings or ["- None in this run."]), "",
                    "Exact quotes and spans do not prove semantic entailment. Manually review quotes in context, "
                    "uncertain items in the checklist, the actual UI, and a fresh incognito run separately.", ""])
    args.out.write_text("\n".join(reports), encoding="utf-8")
    print(f"\nGate {'FAIL' if gate_failed else 'PASS'} | Report: {args.out}")
    return int(gate_failed)


if __name__ == "__main__":
    sys.exit(main())
