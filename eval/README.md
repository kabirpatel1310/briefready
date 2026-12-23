# BriefReady Evaluation Guide

> **Status:** Final local verification completed on the merged implementation at `fa8b69e` plus these evaluator updates: 24/24 evaluator tests and 30/30 strict synthetic fallback cases passed. Targeted hosted workflow verification also passed in rules-only mode. The evaluator validates the current API contract and topic taxonomy defined by `docs/api-contract.md` and `backend/app/models.py`. A passing automated evaluation is not release approval.

## Contents

- `eval/cases.json` — 30 synthetic test cases (`BR-01`–`BR-30`) covering `vague` (10), `hedged` (5), `negated` (5), `specific` (5), and `mixed` (5). Includes CRLF line endings (`BR-29`) and Unicode/non-ASCII text (`BR-06`, `BR-13`, `BR-21`, `BR-23`, `BR-25`, `BR-27`, `BR-29`, `BR-30`).
- `eval/run_eval.py` — Standard-library-only evaluation runner targeting `POST {base}/analyze`.
- `eval/test_run_eval.py` — Standard-library `unittest` regression suite validating the runner's automated checks and edge cases (local tests only, **not** a live backend evaluation).

See [final QA report](../docs/qa-final-2026-12-23.md) for the local benchmark and three targeted hosted analysis/update operations. The complete 30-case suite was not sent to the hosted provider. A complete live AI-provider evaluation remains outstanding.

## API Contract and Topic Taxonomy

`run_eval.py` validates the documented contract. Its topic allowlist is kept aligned with `TopicType` in `backend/app/models.py` and `ALL_TOPICS` in `backend/app/topics.py`; the evaluator unit suite checks for drift.

- **Endpoint:** `POST {base}/analyze` (pass the base URL without `/analyze`; the runner rejects URLs already ending in `/analyze` to prevent duplicate paths).
- **Request JSON:** `{"request_text": "<string>"}`
- **Response JSON:**
  - `mode`: `"llm"` or `"rules_only"`. When `"rules_only"`, `warnings` must contain at least one meaningful fallback warning (non-empty string referencing fallback/rules/limited/offline/unavailable/model/etc.).
  - `claims`: list of objects with canonical `label` (`"confirmed"` or `"unclear"`), `topic` in the backend taxonomy, and exact evidence span (`quote`, `start`, `end` integers with `source[start:end] == quote`).
  - `excluded`: list of objects with `label == "excluded"`, `topic` in the backend taxonomy, and exact evidence span.
  - `missing`: list of objects with `topic` in the backend taxonomy. If `label` is present, it must equal `"missing"`.
  - `questions`: list of non-empty strings or objects with non-empty `question`/`text` (optional `topic` validated against the backend taxonomy).
  - `warnings`: list of non-empty strings.
  - `brief`: object containing lists `fields`, `checklist`, `exclusions`, and `needs_clarification`:
    - `brief.fields`: objects requiring a canonical `status` (`"confirmed"`, `"unclear"`, `"excluded"`, `"missing"`). Optional `topic` must be in the backend taxonomy. Confirmed fields are validated against confirmed claims using `quote` and/or `topic`; `start`/`end` are validated only if present.
    - `brief.checklist`: non-empty strings or objects (`text`/`item`/`title`). If `status`/`label` is present, it must be `"confirmed"`. Items referencing excluded or unclear/hedged claims, non-deliverable/feature topics, or unsupported content are rejected. Every passing item is still flagged for manual semantic review.
    - `brief.exclusions` / `brief.needs_clarification`: non-empty strings or objects with optional canonical `status` and canonical `topic`.
- **Backend topic taxonomy:** `accounts`, `audience`, `budget`, `content`, `deadline`, `definition_of_done`, `deliverable`, `exclusions`, `features`, `goal`, `hosting`, `integrations`, `maintenance`, `pages`, `payments`, `platform`, `style`.

Unknown topics and non-string topic values continue to fail validation; taxonomy alignment does not relax schema, evidence, checklist, or expected-label checks.

## Running Local Regression Tests

These tests exercise `eval/run_eval.py` against synthetic in-memory payloads and do **not** call or validate any live backend:

```bash
python -B -m unittest discover -s eval -p "test_*.py" -v
```

## Running a Live Backend Evaluation

Run commands from the repository root using Python 3 (standard library only). Use a trusted base URL without `/analyze`, credentials, query string, or fragment.

Only run against an explicitly authorized test backend. Use synthetic requests and keep the provider offline or mocked when verifying fallback. Do not stress a shared deployment.

### Smoke test (first 3 cases)

```bash
python -B eval/run_eval.py --url http://localhost:8000 --limit 3 --out eval/smoke-results.md
```

### Full evaluation (all 30 cases)

The default `--interval 4` waits 4 seconds between requests to stay below a 20/minute API limit (~2 minutes total for 30 cases).

```bash
python -B eval/run_eval.py --url http://localhost:8000 --target-commit <backend-sha> --out eval/results.md
```

Add `--strict-labels` to also fail the automated exit code on missed expected topic labels.

### Common options

| Flag | Default | Purpose |
|---|---|---|
| `--url` | `http://localhost:8000` | Trusted backend base URL (without `/analyze`) |
| `--cases` | `eval/cases.json` | Path to evaluation dataset |
| `--out` | `eval/results.md` | Output Markdown report path |
| `--target-commit` | `unknown` | Deployed/running backend commit SHA |
| `--timeout` | `30` | Per-request timeout in seconds |
| `--interval` | `4` | Seconds between requests |
| `--limit` | *(none)* | Run only the first `N` cases |
| `--strict-labels` | `false` | Treat missed expected labels as a gate failure |

Avoid committing scratch output reports. Save curated, verified run evidence with commit SHA and UTC timestamp under `docs/evidence/` after manual review.

## Strengthened Checks & Report Sections

The report separates outcomes into distinct sections rather than collapsing them into a single score:

1. **Response/schema validity** — malformed structures, invalid/missing labels or statuses, unknown topics, vacuous empty responses (fail even without `--strict-labels`), contradictory overlapping/identical confirmation+exclusion pairs, missing `rules_only` fallback warning, and request errors.
2. **Evidence and offset validity** — invalid `quote`/`start`/`end` spans (including `bool` vs `int`, Unicode/emoji and CRLF offsets) and confirmed `brief.fields` not backed by matching confirmed claims.
3. **Forbidden confirmations** — confirmed claims or confirmed `brief.fields` whose topic is listed in `must_not_confirm`.
4. **Expected-label coverage** — per-label recall for `confirmed`, `unclear`, `excluded`, and `missing`.
5. **Checklist validation** — rejects blank, non-confirmed, excluded, unclear/hedged, non-deliverable/feature, or unsupported checklist items.
6. **Fallback rate** — proportion of responding cases returning `rules_only`.
7. **Latency** — mean and p95 response time in milliseconds.
8. **Manual semantic review status** — always reported as `REQUIRED` pending human review.

**Exit code `0` means automated checks passed only — it never grants final release approval.**

## Remaining Limitations & Manual Verification

Even with hardened checks, automated validation cannot establish semantic truth:

- **Exact quotes do not prove entailment:** `source[start:end] == quote` proves character provenance only, not polarity, hedging, or scope meaning. A negated/hedged claim mislabeled under an unguarded topic passes automated checks and must be caught during manual review.
- **Topic-level contradictions across distinct spans:** Different non-overlapping quotes sharing a topic (e.g., confirmed `"contact form"` and excluded `"newsletter signup"` under `features`) are allowed and flagged for manual review rather than rejected.
- **Checklist paraphrase matching:** Lightweight token overlap catches unrelated invented items while permitting paraphrases, so every checklist item still requires manual semantic verification against confirmed deliverable/feature claims.
- **Contract drift:** The evaluator regression suite compares its allowlist with the backend model and canonical topic list. Automated checks still do not establish semantic truth.
- **UI & privacy checks:** Run a synthetic case in an incognito window to verify source quote traceability, editing, approval, copy, keyboard navigation, 375 px mobile layout, and visible `rules_only` warnings per `docs/user-testing.md` and `docs/evidence/README.md`.
