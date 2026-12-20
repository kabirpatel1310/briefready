# BriefReady Evaluation Guide

> **Status:** Live evaluation is **pending**. No backend exists on `origin/main` yet, and the request/response contract assumed by `eval/run_eval.py` is **provisional** until Kabir publishes and confirms `docs/api-contract.md` (and Tiya confirms the expected topic vocabulary in `eval/cases.json`).

## Contents

- `eval/cases.json` — 30 synthetic test cases (`BR-01`–`BR-30`) covering five categories: `vague` (10), `hedged` (5), `negated` (5), `specific` (5), and `mixed` (5). Includes CRLF line endings (`BR-29`) and Unicode/non-ASCII text (`BR-06`, `BR-13`, `BR-21`, `BR-23`, `BR-25`, `BR-27`, `BR-29`, `BR-30`).
- `eval/run_eval.py` — Standard-library-only release-gate runner targeting `POST {base}/analyze`.

No live evaluation results have been recorded yet.

## Provisional API Contract Assumed by `run_eval.py`

Until `docs/api-contract.md` is added and confirmed by Kabir, the runner assumes:

- **Endpoint:** `POST {base}/analyze`
- **Request JSON:** `{"request_text": "<string>"}`
- **Response JSON:**
  - `mode`: `"llm"` or `"rules_only"`
  - `claims`: list of objects with `label` (`"confirmed"` or `"unclear"`), `topic` (non-empty string), `quote`, `start`, `end` (`source[start:end] == quote`)
  - `excluded`: list of objects with `label` (`"excluded"`), `topic`, `quote`, `start`, `end`
  - `missing`: list of objects with `topic` (non-empty string)
  - `questions`, `warnings`: lists
  - `brief`: object containing lists `fields`, `checklist`, `exclusions`, `needs_clarification`; any `fields` entry with `status == "confirmed"` must have a `quote` present in `source` and backed by a matching confirmed claim's `quote`
- **Expected topic vocabulary:** `accounts`, `budget`, `content`, `deadline`, `deliverable`, `features`, `integrations`, `pages`, `payments`, `platform`, `style`

Reconcile any differences against `docs/api-contract.md` before running a release gate.

## Running the Evaluation

Run commands from the repository root using Python 3 (standard library only). Use a trusted BriefReady backend base URL without trailing `/analyze`, credentials, query string, or fragment.

### Smoke test (first 3 cases)

```bash
python eval/run_eval.py --url http://localhost:8000 --limit 3 --out eval/smoke-results.md
```

### Full evaluation (all 30 cases)

The default `--interval 4` waits 4 seconds between requests to stay below a 20/minute API limit (~2 minutes total for 30 cases).

```bash
python eval/run_eval.py --url http://localhost:8000 --target-commit <backend-sha> --out eval/results.md
```

To also fail the exit code on missed expected topic labels:

```bash
python eval/run_eval.py --url http://localhost:8000 --target-commit <backend-sha> --strict-labels --out eval/results.md
```

### Common options

| Flag | Default | Purpose |
|---|---|---|
| `--url` | `http://localhost:8000` | Trusted backend base URL |
| `--cases` | `eval/cases.json` | Path to evaluation dataset |
| `--out` | `eval/results.md` | Output Markdown report path |
| `--target-commit` | `unknown` | Deployed/running backend commit SHA |
| `--timeout` | `30` | Per-request timeout in seconds |
| `--interval` | `4` | Seconds between requests |
| `--limit` | *(none)* | Run only the first `N` cases |
| `--strict-labels` | `false` | Treat missed expected labels as a gate failure |

Avoid committing scratch output reports. Save curated, verified run evidence with commit SHA and UTC timestamp under `docs/evidence/` after reviewing it.

## Interpreting Results

- **Exit code `0` / `Gate PASS`:** No evidence/scope-gate violations, no schema/other evidence violations, no request errors, and (when `--strict-labels` is set) no missed expected labels.
- **Exit code `1` / `Gate FAIL`:** One or more of the following occurred:
  - **Evidence/scope-gate violations:** A `must_not_confirm` topic was confirmed, a confirmed claim had an invalid span (`quote`/`start`/`end`), or a confirmed `brief.fields` entry lacked an exact source quote or matching confirmed claim.
  - **Schema/other evidence violations:** Missing/wrong-typed top-level or `brief` fields, invalid `mode`, invalid label/topic, or invalid span on `unclear`/`excluded` rows.
  - **Request errors:** Non-200 HTTP status, network/timeout error, or invalid JSON response.
  - **Missed expected labels** (only fails the gate with `--strict-labels`).
- **Per-case outcomes:** `Pass`, `Label misses`, `FAIL safety/schema`, or `Error: ...`.
- **Reported metrics:** `rules_only` response rate, mean/p95 latency, and per-label expected topic recall (`confirmed`, `unclear`, `excluded`, `missing`).

## Automated-Check Limits & Manual Verification

Passing `run_eval.py` does **not** prove the product is safe or accurate on its own. Current known gaps in the automated runner include:

- **Empty/vacuous responses:** Returning empty lists passes unless `--strict-labels` is enabled.
- **Uninspected list contents:** `brief.checklist`, `brief.exclusions`, `brief.needs_clarification`, `questions`, and `warnings` are only checked to be lists; unconfirmed, uncertain, or excluded items leaking into `brief.checklist` are not caught automatically.
- **Partial `brief.fields` checks:** Only `status == "confirmed"` entries are validated, without checking matching `topic`, span offsets (`start`/`end`), or typos/variants of `status` (e.g., `"Confirmed"`, `"verified"`).
- **Topic synonyms and cross-label contradictions:** `must_not_confirm` checks exact canonical topic names on `claims` only, and the same topic can appear simultaneously in conflicting lists (e.g., `confirmed` and `excluded`).
- **Fallback disclosure:** `mode == "rules_only"` does not verify that `warnings` contains a user-visible fallback notice.
- **Semantic entailment:** `source[start:end] == quote` confirms character provenance only, not meaning, negation, or hedging.

Before approving a build, manually review:

1. **Semantic support:** Read each confirmed quote in full source context. Verify negated (`BR-16`–`BR-20`), hedged (`BR-11`–`BR-15`), and vague (`BR-01`–`BR-10`) phrasing is never turned into confirmed scope.
2. **Checklist & brief alignment:** Confirm every item in `brief.checklist` corresponds to a genuinely confirmed claim; verify uncertain items stay in `needs_clarification` and exclusions stay in `exclusions`.
3. **Fallback behavior:** If any response uses `rules_only`, confirm the UI displays a clear warning and preserves the original input.
4. **End-to-end UI review:** Spot-check a synthetic run in an incognito window (source quote traceability, editing, approval, copy, keyboard navigation, and 375 px mobile layout) per `docs/user-testing.md` and `docs/evidence/README.md`.
