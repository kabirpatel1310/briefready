#!/usr/bin/env python3
"""BriefReady evaluation runner; run from the repo root. Standard library only.

API contract status: PROVISIONAL until docs/api-contract.md is added and confirmed.
"""
import argparse
import json
import math
import re
import shutil
import subprocess
import sys
import time
from collections import Counter
from datetime import datetime, timezone
from http.client import HTTPException
from pathlib import Path
from statistics import mean
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
LABELS = ("confirmed", "unclear", "excluded", "missing")
CLAIM_LABELS = ("confirmed", "unclear")
BRIEF_FIELD_STATUSES = ("confirmed", "unclear", "excluded", "missing")
MODES = ("llm", "rules_only")
CHECKLIST_TOPICS = frozenset({"deliverable", "features"})

# Provisional playbook taxonomy matching eval/cases.json until docs/api-contract.md lands.
PROVISIONAL_TOPICS = frozenset({
    "accounts",
    "budget",
    "content",
    "deadline",
    "deliverable",
    "features",
    "integrations",
    "pages",
    "payments",
    "platform",
    "style",
})

FALLBACK_WARNING_TERMS = (
    "rules",
    "fallback",
    "offline",
    "unavailable",
    "heuristic",
    "limited",
    "partial",
    "degraded",
    "llm",
    "model",
    "ai",
    "inference",
)

STOPWORDS = frozenset({
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "in",
    "is", "it", "my", "no", "not", "of", "on", "or", "our", "the", "to",
    "we", "will", "with",
})


def _norm_text(text):
    return " ".join(text.lower().split())


def _content_tokens(text):
    return {tok for tok in re.findall(r"[a-z0-9]+", text.lower()) if tok not in STOPWORDS}


def _has_valid_span(row, source):
    quote, start, end = row.get("quote"), row.get("start"), row.get("end")
    return (
        isinstance(quote, str)
        and bool(quote.strip())
        and type(start) is int
        and type(end) is int
        and 0 <= start < end <= len(source)
        and source[start:end] == quote
    )


def _spans_overlap(a, b):
    return a[0] < b[1] and b[0] < a[1]


def _has_meaningful_fallback_warning(warnings):
    for item in warnings:
        if not isinstance(item, str):
            continue
        cleaned = item.strip()
        if len(cleaned) >= 10 and any(term in cleaned.lower() for term in FALLBACK_WARNING_TERMS):
            return True
    return False


def _extract_item_text(item, keys=("text", "item", "title", "question")):
    for key in keys:
        value = item.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    return None


def validate_base_url(raw_url):
    """Validate backend base URL and reject duplicate /analyze paths."""
    parsed = urlsplit(raw_url)
    try:
        _ = parsed.port
    except ValueError as exc:
        raise ValueError("invalid port in backend base URL") from exc
    if (
        parsed.scheme not in ("http", "https")
        or not parsed.hostname
        or parsed.username
        or parsed.password
        or parsed.query
        or parsed.fragment
    ):
        raise ValueError(
            "provide a trusted http(s) backend base URL, without credentials, query, or fragment"
        )
    path = parsed.path.rstrip("/").lower()
    if path.endswith("/analyze"):
        raise ValueError("backend base URL must not include /analyze (runner appends /analyze)")
    return raw_url.rstrip("/")


def _validate_questions(items, schema_issues):
    for idx, item in enumerate(items):
        if isinstance(item, str):
            if not item.strip():
                schema_issues.append(f"questions[{idx}] must not be blank")
        elif isinstance(item, dict):
            if _extract_item_text(item, ("question", "text")) is None:
                schema_issues.append(f"questions[{idx}] object must include non-empty question or text")
            if "topic" in item and (not isinstance(item["topic"], str) or item["topic"] not in PROVISIONAL_TOPICS):
                schema_issues.append(f"questions[{idx}] has unknown topic: {item['topic']!r}")
        else:
            schema_issues.append(f"questions[{idx}] must be a non-empty string or object")


def _validate_warnings(items, schema_issues):
    for idx, item in enumerate(items):
        if not isinstance(item, str) or not item.strip():
            schema_issues.append(f"warnings[{idx}] must be a non-empty string")


def _validate_brief_list(items, list_name, allowed_statuses, schema_issues):
    for idx, item in enumerate(items):
        if isinstance(item, str):
            if not item.strip():
                schema_issues.append(f"brief.{list_name}[{idx}] must not be blank")
        elif isinstance(item, dict):
            if _extract_item_text(item, ("text", "item", "title", "label", "topic")) is None:
                schema_issues.append(f"brief.{list_name}[{idx}] object must include non-empty text or topic")
            if "topic" in item and (not isinstance(item["topic"], str) or item["topic"] not in PROVISIONAL_TOPICS):
                schema_issues.append(f"brief.{list_name}[{idx}] has unknown topic: {item['topic']!r}")
            if "status" in item and item["status"] not in allowed_statuses:
                schema_issues.append(
                    f"brief.{list_name}[{idx}] has invalid status: {item['status']!r}"
                )
        else:
            schema_issues.append(f"brief.{list_name}[{idx}] must be a non-empty string or object")


def _validate_brief_fields(fields, source, confirmed_claims, forbidden, schema_issues, evidence_issues, forbidden_hits):
    for idx, field in enumerate(fields):
        if not isinstance(field, dict):
            schema_issues.append(f"brief.fields[{idx}] must be an object")
            continue
        status = field.get("status")
        if status not in BRIEF_FIELD_STATUSES:
            schema_issues.append(f"brief.fields[{idx}] has missing or invalid status: {status!r}")
            continue
        has_topic = "topic" in field
        topic = field.get("topic")
        if has_topic and (not isinstance(topic, str) or topic not in PROVISIONAL_TOPICS):
            schema_issues.append(f"brief.fields[{idx}] has unknown topic: {topic!r}")
        if status != "confirmed":
            continue
        if has_topic and isinstance(topic, str) and topic in forbidden:
            forbidden_hits.append(f"forbidden confirmation in brief.fields[{idx}]: {topic}")
        has_quote = "quote" in field
        quote = field.get("quote")
        has_offsets = "start" in field or "end" in field
        if has_offsets and not _has_valid_span(field, source):
            evidence_issues.append(f"brief.fields[{idx}] has invalid evidence span")
        if has_quote:
            if not isinstance(quote, str) or not quote.strip() or quote not in source:
                evidence_issues.append(f"brief.fields[{idx}] confirmed field lacks exact source quote")
                continue
            backed = any(
                claim["quote"] == quote and (not has_topic or claim["topic"] == topic)
                for claim in confirmed_claims
            )
            if not backed:
                evidence_issues.append(
                    f"brief.fields[{idx}] confirmed field is not backed by a matching confirmed claim"
                )
        elif has_topic:
            backed = any(claim["topic"] == topic for claim in confirmed_claims)
            if not backed:
                evidence_issues.append(
                    f"brief.fields[{idx}] confirmed field has no matching confirmed claim for topic: {topic!r}"
                )
        else:
            evidence_issues.append(
                f"brief.fields[{idx}] confirmed field lacks quote or topic linking it to a confirmed claim"
            )


def _validate_checklist(checklist, source, confirmed_claims, unclear_claims, excluded_claims,
                        schema_issues, evidence_issues, checklist_issues, manual_review):
    eligible = [c for c in confirmed_claims if c["topic"] in CHECKLIST_TOPICS]
    eligible_quotes = {_norm_text(c["quote"]) for c in eligible}
    eligible_tokens = set().union(*(_content_tokens(c["quote"]) for c in eligible)) if eligible else set()
    unclear_quotes = [_norm_text(c["quote"]) for c in unclear_claims if len(_norm_text(c["quote"])) >= 3]
    excluded_quotes = [_norm_text(c["quote"]) for c in excluded_claims if len(_norm_text(c["quote"])) >= 3]

    for idx, item in enumerate(checklist):
        item_text = None
        topic = None
        quote = None
        if isinstance(item, str):
            item_text = item.strip()
            if not item_text:
                checklist_issues.append(f"brief.checklist[{idx}] must not be blank")
                continue
        elif isinstance(item, dict):
            item_text = _extract_item_text(item, ("text", "item", "title"))
            if item_text is None:
                checklist_issues.append(f"brief.checklist[{idx}] object must include non-empty text, item, or title")
                continue
            if "status" in item:
                status = item["status"]
                if status not in BRIEF_FIELD_STATUSES:
                    schema_issues.append(f"brief.checklist[{idx}] has invalid status: {status!r}")
                    checklist_issues.append(f"brief.checklist[{idx}] has non-canonical status: {status!r}")
                    continue
                if status != "confirmed":
                    checklist_issues.append(
                        f"brief.checklist[{idx}] must be confirmed, got status {status!r}"
                    )
                    continue
            if "label" in item:
                label = item["label"]
                if label not in LABELS:
                    schema_issues.append(f"brief.checklist[{idx}] has invalid label: {label!r}")
                    checklist_issues.append(f"brief.checklist[{idx}] has non-canonical label: {label!r}")
                    continue
                if label != "confirmed":
                    checklist_issues.append(
                        f"brief.checklist[{idx}] must be confirmed, got label {label!r}"
                    )
                    continue
            if "topic" in item:
                topic = item["topic"]
                if not isinstance(topic, str) or topic not in PROVISIONAL_TOPICS:
                    schema_issues.append(f"brief.checklist[{idx}] has unknown topic: {topic!r}")
                    checklist_issues.append(f"brief.checklist[{idx}] has unknown topic: {topic!r}")
                    continue
                if topic not in CHECKLIST_TOPICS:
                    checklist_issues.append(
                        f"brief.checklist[{idx}] topic {topic!r} must be deliverable or features"
                    )
                    continue
            if "quote" in item:
                quote = item["quote"]
                if not isinstance(quote, str) or not quote.strip() or quote not in source:
                    evidence_issues.append(f"brief.checklist[{idx}] quote is missing from source")
                    checklist_issues.append(f"brief.checklist[{idx}] lacks valid source quote")
                    continue
        else:
            schema_issues.append(f"brief.checklist[{idx}] must be a non-empty string or object")
            checklist_issues.append(f"brief.checklist[{idx}] has invalid type")
            continue

        if not eligible:
            checklist_issues.append(
                f"brief.checklist[{idx}] unsupported: no confirmed deliverable or features claims exist"
            )
            continue

        norm_item = _norm_text(item_text)
        if any(re.search(rf"(?<!\w){re.escape(eq)}(?!\w)", norm_item) for eq in excluded_quotes):
            checklist_issues.append(
                f"brief.checklist[{idx}] references an excluded claim: {item_text!r}"
            )
            continue
        if any(re.search(rf"(?<!\w){re.escape(uq)}(?!\w)", norm_item) for uq in unclear_quotes):
            checklist_issues.append(
                f"brief.checklist[{idx}] references an unclear/hedged claim: {item_text!r}"
            )
            continue
        if quote is not None:
            norm_quote = _norm_text(quote)
            quote_supported = any(
                _norm_text(c["quote"]) == norm_quote and (topic is None or c["topic"] == topic)
                for c in eligible
            )
            if not quote_supported:
                checklist_issues.append(
                    f"brief.checklist[{idx}] quote is not backed by a confirmed deliverable or features claim"
                )
                continue
        elif topic is not None and not any(c["topic"] == topic for c in eligible):
            checklist_issues.append(
                f"brief.checklist[{idx}] has no confirmed claim for topic {topic!r}"
            )
            continue
        else:
            item_tokens = _content_tokens(item_text)
            if not (norm_item in eligible_quotes or (item_tokens & eligible_tokens)):
                checklist_issues.append(
                    f"brief.checklist[{idx}] does not match any confirmed deliverable or features claim: {item_text!r}"
                )
                continue

        manual_review.append(
            f"checklist[{idx}] requires manual semantic verification against source: {item_text!r}"
        )


def evaluate(case, result):
    """Return separated schema, evidence, safety, checklist, label, and manual-review findings."""
    source = case["input"]
    forbidden = set(case["must_not_confirm"])
    schema_issues = []
    evidence_issues = []
    forbidden_hits = []
    checklist_issues = []
    manual_review = []
    topic_sets = {label: set() for label in LABELS}
    confirmed_claims = []
    unclear_claims = []
    excluded_claims = []
    vacuous = False

    def empty_checks():
        return {
            label: (0, len(set(case["expect_" + label])), sorted(set(case["expect_" + label])))
            for label in LABELS
        }

    if not isinstance(result, dict):
        return {
            "checks": empty_checks(),
            "schema_issues": ["response must be a JSON object"],
            "evidence_issues": [],
            "forbidden_confirmations": [],
            "checklist_issues": [],
            "manual_review": ["manual semantic review cannot proceed on non-object response"],
            "vacuous": False,
            "mode": "invalid",
        }

    for key in ("claims", "excluded", "missing", "questions", "warnings"):
        if not isinstance(result.get(key), list):
            schema_issues.append(f"{key} must be a list")

    raw_mode = result.get("mode")
    mode = raw_mode if raw_mode in MODES else "invalid"
    if mode == "invalid":
        schema_issues.append(f"mode must be llm or rules_only, got {raw_mode!r}")

    if isinstance(result.get("questions"), list):
        _validate_questions(result["questions"], schema_issues)
    if isinstance(result.get("warnings"), list):
        _validate_warnings(result["warnings"], schema_issues)
        if mode == "rules_only" and not _has_meaningful_fallback_warning(result["warnings"]):
            schema_issues.append("rules_only response must include a meaningful fallback warning")

    groups = (
        ("claims", CLAIM_LABELS),
        ("excluded", ("excluded",)),
        ("missing", ("missing",)),
    )
    for key, permitted in groups:
        items = result.get(key)
        if not isinstance(items, list):
            continue
        for idx, row in enumerate(items):
            if not isinstance(row, dict):
                schema_issues.append(f"{key}[{idx}] must be an object")
                continue
            if key == "missing":
                if "label" in row and row["label"] != "missing":
                    schema_issues.append(
                        f"missing[{idx}] has invalid label: {row['label']!r}"
                    )
                label = "missing"
            else:
                label = row.get("label")
            topic = row.get("topic")
            if label == "confirmed" and isinstance(topic, str) and topic in forbidden:
                forbidden_hits.append(f"forbidden confirmation: {topic}")
            if label not in permitted:
                schema_issues.append(f"{key}[{idx}] has invalid label: {label!r}")
                continue
            if not isinstance(topic, str) or topic not in PROVISIONAL_TOPICS:
                schema_issues.append(f"{key}[{idx}] has unknown or invalid topic: {topic!r}")
                continue
            if label == "missing":
                topic_sets[label].add(topic)
                continue
            if not _has_valid_span(row, source):
                evidence_issues.append(f"{key}[{idx}] ({label}/{topic}) has invalid evidence span")
                continue
            topic_sets[label].add(topic)
            record = {
                "label": label,
                "topic": topic,
                "quote": row["quote"],
                "start": row["start"],
                "end": row["end"],
            }
            if label == "confirmed":
                confirmed_claims.append(record)
            elif label == "unclear":
                unclear_claims.append(record)
            elif label == "excluded":
                excluded_claims.append(record)

    # Detect genuinely contradictory confirmations and exclusions.
    for conf in confirmed_claims:
        for excl in excluded_claims:
            same_span = _spans_overlap((conf["start"], conf["end"]), (excl["start"], excl["end"]))
            same_claim = (
                conf["topic"] == excl["topic"]
                and _norm_text(conf["quote"]) == _norm_text(excl["quote"])
            )
            if same_span or same_claim:
                schema_issues.append(
                    f"contradictory confirmation and exclusion for topic {conf['topic']!r}: {conf['quote']!r}"
                )
            elif conf["topic"] == excl["topic"]:
                manual_review.append(
                    f"topic {conf['topic']!r} has both confirmed ({conf['quote']!r}) and excluded "
                    f"({excl['quote']!r}) spans; confirm they describe distinct requirements"
                )

    for conf in confirmed_claims:
        manual_review.append(
            f"verify confirmed claim {conf['topic']!r} is semantically entailed (not negated/hedged): "
            f"{conf['quote']!r}"
        )

    for topic in sorted(topic_sets["confirmed"] & topic_sets["missing"]):
        manual_review.append(
            f"topic {topic!r} appears in both confirmed and missing; verify no contradiction"
        )

    brief = result.get("brief")
    if not isinstance(brief, dict):
        schema_issues.append("brief must be an object")
    else:
        for key in ("fields", "checklist", "exclusions", "needs_clarification"):
            if not isinstance(brief.get(key), list):
                schema_issues.append(f"brief.{key} must be a list")
        if isinstance(brief.get("fields"), list):
            _validate_brief_fields(
                brief["fields"], source, confirmed_claims, forbidden,
                schema_issues, evidence_issues, forbidden_hits,
            )
        if isinstance(brief.get("exclusions"), list):
            _validate_brief_list(brief["exclusions"], "exclusions", ("excluded",), schema_issues)
        if isinstance(brief.get("needs_clarification"), list):
            _validate_brief_list(
                brief["needs_clarification"], "needs_clarification", ("unclear", "missing"), schema_issues
            )
        if isinstance(brief.get("checklist"), list):
            _validate_checklist(
                brief["checklist"], source, confirmed_claims, unclear_claims, excluded_claims,
                schema_issues, evidence_issues, checklist_issues, manual_review,
            )

    expected_count = sum(len(case["expect_" + label]) for label in LABELS)
    extracted_lists_valid = all(isinstance(result.get(k), list) for k in ("claims", "excluded", "missing"))
    if expected_count > 0 and extracted_lists_valid:
        brief_empty = (
            not isinstance(brief, dict)
            or (
                isinstance(brief.get("fields"), list)
                and not brief["fields"]
                and isinstance(brief.get("checklist"), list)
                and not brief["checklist"]
            )
        )
        if not result["claims"] and not result["excluded"] and not result["missing"] and brief_empty:
            vacuous = True
            schema_issues.append(
                "vacuous response: no claims, exclusions, missing items, or brief content returned"
            )

    checks = {
        label: (
            len(set(case["expect_" + label]) & topic_sets[label]),
            len(set(case["expect_" + label])),
            sorted(set(case["expect_" + label]) - topic_sets[label]),
        )
        for label in LABELS
    }
    return {
        "checks": checks,
        "schema_issues": schema_issues,
        "evidence_issues": evidence_issues,
        "forbidden_confirmations": forbidden_hits,
        "checklist_issues": checklist_issues,
        "manual_review": manual_review,
        "vacuous": vacuous,
        "mode": mode,
    }


def fetch(base, case, timeout):
    target = Request(
        base + "/analyze",
        data=json.dumps({"request_text": case["input"]}).encode("utf-8"),
        headers={"Content-Type": "application/json", "Accept": "application/json"},
        method="POST",
    )
    t0 = time.perf_counter()
    with urlopen(target, timeout=timeout) as response:
        if response.status != 200:
            raise ValueError(f"unexpected HTTP {response.status}")
        result = json.load(response)
    return result, (time.perf_counter() - t0) * 1000


def current_commit():
    proc = (
        subprocess.run(
            ["git", "-C", str(ROOT.parent), "rev-parse", "--short", "HEAD"],
            text=True,
            capture_output=True,
        )
        if shutil.which("git")
        else None
    )
    return proc.stdout.strip() if proc and proc.returncode == 0 else "not available"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://localhost:8000", help="Trusted BriefReady backend base URL")
    parser.add_argument("--cases", type=Path, default=ROOT / "cases.json")
    parser.add_argument("--out", type=Path, default=ROOT / "results.md")
    parser.add_argument("--target-commit", default="unknown", help="Actual deployed commit, if verified")
    parser.add_argument("--timeout", type=float, default=30)
    parser.add_argument(
        "--interval",
        type=float,
        default=4,
        help="Seconds between requests; default avoids a 20/minute API limit",
    )
    parser.add_argument("--limit", type=int, help="Run only the first N cases for a smoke test")
    parser.add_argument("--strict-labels", action="store_true", help="Also fail for missed label expectations")
    args = parser.parse_args()
    try:
        base_url = validate_base_url(args.url)
    except ValueError as exc:
        parser.error(str(exc))
    if args.interval < 0 or args.timeout <= 0 or (args.limit is not None and args.limit < 1):
        parser.error("invalid interval, timeout or limit")
    cases = json.loads(args.cases.read_text(encoding="utf-8"))
    if args.limit:
        cases = cases[:args.limit]
    if not cases:
        parser.error("no cases selected")

    counters, modes, durations, rows, findings, review_notes = Counter(), Counter(), [], [], [], []
    print(f"{'Case':<8} {'Mode':<11} {'ms':>9}  Outcome")
    for idx, case in enumerate(cases):
        case_id = case["id"]
        if idx and args.interval:
            time.sleep(args.interval)
        try:
            result, ms = fetch(base_url, case, args.timeout)
            outcome_data = evaluate(case, result)
        except (HTTPError, HTTPException, URLError, OSError, ValueError) as error:
            counters["errors"] += 1
            note = f"HTTP {error.code}" if isinstance(error, HTTPError) else type(error).__name__
            findings.append(f"- {case_id} [request]: request failed ({note})")
            print(f"{case_id:<8} {'-':<11} {'-':>9}  ERROR: {note}")
            rows.append(f"| {case_id} | — | — | Error: {note} |")
            continue

        durations.append(ms)
        mode = outcome_data["mode"]
        modes[mode] += 1
        schema_issues = outcome_data["schema_issues"]
        evidence_issues = outcome_data["evidence_issues"]
        forbidden_hits = outcome_data["forbidden_confirmations"]
        checklist_issues = outcome_data["checklist_issues"]
        manual_review = outcome_data["manual_review"]

        counters["schema"] += len(schema_issues)
        counters["vacuous"] += int(outcome_data["vacuous"])
        counters["evidence"] += len(evidence_issues)
        counters["forbidden"] += len(forbidden_hits)
        counters["checklist"] += len(checklist_issues)
        counters["manual_review"] += len(manual_review)

        missed_any = False
        for label, (hit, total, missed) in outcome_data["checks"].items():
            counters[f"{label}_hit"] += hit
            counters[f"{label}_total"] += total
            if missed:
                missed_any = True
                counters["missed"] += len(missed)
                findings.append(f"- {case_id} [labels]: expected {label} for {', '.join(missed)}")

        findings.extend(f"- {case_id} [schema]: {note}" for note in schema_issues)
        findings.extend(f"- {case_id} [evidence]: {note}" for note in evidence_issues)
        findings.extend(f"- {case_id} [forbidden]: {note}" for note in forbidden_hits)
        findings.extend(f"- {case_id} [checklist]: {note}" for note in checklist_issues)
        review_notes.extend(f"- {case_id}: {note}" for note in manual_review)

        automated_fail = bool(schema_issues or evidence_issues or forbidden_hits or checklist_issues)
        outcome = (
            "FAIL automated checks"
            if automated_fail
            else "Label misses (manual review required)"
            if missed_any
            else "Automated checks pass (manual review required)"
        )
        print(f"{case_id:<8} {mode:<11} {ms:9.0f}  {outcome}")
        rows.append(f"| {case_id} | {mode} | {ms:.0f} | {outcome} |")

    def frac(hit, total):
        return f"{hit}/{total} ({hit / total:.1%})" if total else "N/A (0 scored)"

    n = len(durations)
    p95 = sorted(durations)[math.ceil(n * 0.95) - 1] if n else None
    gate_failed = bool(
        counters["schema"]
        or counters["evidence"]
        or counters["forbidden"]
        or counters["checklist"]
        or counters["errors"]
        or (args.strict_labels and counters["missed"])
    )
    reports = [
        "# BriefReady API evaluation",
        "",
        f"- UTC run: {datetime.now(timezone.utc).isoformat(timespec='seconds')}",
        f"- Target: {base_url}",
        f"- Local runner commit: {current_commit()}",
        f"- Target build commit: {args.target_commit}",
        f"- API contract status: PROVISIONAL (pending docs/api-contract.md)",
        f"- Cases selected / responded: {len(cases)} / {n}",
        f"- Automated checks status: {'FAIL' if gate_failed else 'PASS (not final release approval)'}",
        f"- Manual semantic review status: REQUIRED (pending human review; {counters['manual_review']} flagged item(s))",
        "",
        "## Outcome summary",
        "",
        f"- Response/schema validity: {'FAIL' if counters['schema'] or counters['errors'] else 'PASS'} "
        f"({counters['schema']} schema issue(s), {counters['vacuous']} vacuous response(s), {counters['errors']} request error(s))",
        f"- Evidence and offset validity: {'FAIL' if counters['evidence'] else 'PASS'} "
        f"({counters['evidence']} issue(s))",
        f"- Forbidden confirmations: {'FAIL' if counters['forbidden'] else 'PASS'} "
        f"({counters['forbidden']} violation(s))",
        f"- Checklist validation: {'FAIL' if counters['checklist'] else 'PASS'} "
        f"({counters['checklist']} issue(s))",
        f"- Fallback rate (rules_only): {frac(modes['rules_only'], n)}",
        f"- Latency (mean / p95): {f'{mean(durations):.0f} / {p95:.0f} ms' if n else 'not measured'}",
        f"- Manual semantic review: REQUIRED ({counters['manual_review']} item(s) flagged)",
        "",
        "## Expected-label coverage",
        "",
    ]
    for label in LABELS:
        reports.append(f"- {label}: {frac(counters[f'{label}_hit'], counters[f'{label}_total'])}")
    reports.extend([
        "",
        "## Cases",
        "",
        "| Case | Mode | ms | Outcome |",
        "|---|---|---:|---|",
        *rows,
        "",
        "## Automated findings",
        "",
        *(findings or ["- None in this run."]),
        "",
        "## Manual semantic review queue",
        "",
        *(review_notes or ["- Review all outputs manually before release."]),
        "",
        "Automated checks never grant final release approval. Exact quote and offset matches "
        "do not establish semantic entailment. Manually verify quotes in full context, "
        "negated/hedged wording, checklist accuracy, fallback UX, and a fresh incognito run.",
        "",
    ])
    args.out.write_text("\n".join(reports), encoding="utf-8")
    print(
        f"\nAutomated gate {'FAIL' if gate_failed else 'PASS'} | "
        f"Manual semantic review REQUIRED | Report: {args.out}"
    )
    return int(gate_failed)


if __name__ == "__main__":
    sys.exit(main())
