# QA Foundation Evidence

**Branch:** `feat/docs-eval`
**Published baseline commits:** `e559baf`, `53c3a65`
**API contract status:** Provisional (`docs/api-contract.md` is not yet on `origin/main`)
**Real backend evaluation status:** **Pending** (no backend code exists on `origin/main` yet)

> Automated unit tests and mock HTTP CLI tests validate the **evaluation runner only**. They do **not** validate a live BriefReady backend, model extraction quality, UI behavior, or privacy compliance.

## Published Commits

| Commit | Summary | Key artifacts |
|---|---|---|
| `e559baf` | `test(eval): add Round 2 QA foundation and synthetic evaluation suite` | 8 Round 2 docs (`docs/`), `eval/README.md`, 30 synthetic cases (`eval/cases.json`), stdlib runner (`eval/run_eval.py`) |
| `53c3a65` | `test(eval): harden evaluation runner and add regression tests` | Hardened `eval/run_eval.py`, 21 stdlib `unittest` cases (`eval/test_run_eval.py`), updated `eval/README.md` |

## Completed Local Verification

### 1. Synthetic evaluation dataset (`eval/cases.json`)

- **Total cases:** 30 (`BR-01`–`BR-30`), synthetic requests only, zero duplicate IDs, zero schema/consistency errors.
- **Breakdown:** `vague` (10), `hedged` (5), `negated` (5), `specific` (5), `mixed` (5).
- **Edge cases included:** CRLF line endings (`BR-29`) and Unicode/non-ASCII text (`BR-06`, `BR-13`, `BR-21`, `BR-23`, `BR-25`, `BR-27`, `BR-29`, `BR-30`).
- **Pending review:** Tiya to confirm expected labels and the provisional 11-topic taxonomy (`accounts`, `budget`, `content`, `deadline`, `deliverable`, `features`, `integrations`, `pages`, `payments`, `platform`, `style`).

### 2. Local unit / regression tests (`eval/test_run_eval.py`)

- **Result:** **21/21 passed** (`0.002s`, exit code `0`, Python `3.13.7`) on commit `53c3a6531a941aaa0600e53231ffb6915746a0a6`.
- **Command:** `python -B -m unittest discover -s eval -p "test_*.py" -v`
- **Verbatim output log:** [runner-tests.txt](runner-tests.txt) (`UTC run: 2026-12-20T09:44:18+00:00`).
- **Coverage highlights:** valid response, empty/vacuous response, malformed types/non-object, invalid labels/statuses, unknown/unhashable topics, unsupported confirmations, incorrect/bool offsets, invalid-evidence recall exclusion, negated and hedged confirmations + mandatory manual review flag, unsupported/excluded/hedged checklist items, short excluded-quote word boundaries, unconfirmed brief fields, missing `rules_only` fallback warning, distinct claims sharing a topic, contradictory overlapping spans, Unicode/emoji offsets, multiline/CRLF offsets, base URL validation, and dataset integrity.

### 3. Mock HTTP CLI integration scenarios (runner-only)

Executed `eval/run_eval.py` as a subprocess against a temporary local `http.server` bound to `127.0.0.1` (ephemeral port, `--interval 0`) during the `53c3a65` audit. No persistent raw transcript was archived for that ad-hoc mock server run, and **no real backend was called**:

| Scenario | Exit code | Verified outcome |
|---|---:|---|
| Valid API response | `0` | Report showed `PASS (not final release approval)`, `Manual semantic review status: REQUIRED`, and separated pass metrics |
| Empty API response | `1` | Failed with `1 vacuous response(s)` under `Response/schema validity: FAIL` |
| Malformed JSON | `1` | Failed with `1 request error(s)` (`JSONDecodeError`) |
| HTTP 500 response | `1` | Failed with `1 request error(s)` (`HTTP 500`) |
| Request timeout (`0.3s` vs `1.5s` delay) | `1` | Failed with `1 request error(s)` (`TimeoutError`) |
| Incorrect evidence offsets | `1` | Failed with `Evidence and offset validity: FAIL`; invalid claim excluded from recall (`confirmed: 2/3 (66.7%)`) |
| Duplicate `/analyze` in `--url` | `2` | Rejected by CLI argument validation (`must not include /analyze`) |

### 4. Audit Issues Fixed in `53c3a65`

1. **Unhashable `topic` crash:** Guarded `PROVISIONAL_TOPICS` and `CHECKLIST_TOPICS` membership checks with `isinstance(..., str)` so malformed JSON values (`list`/`dict`) report schema issues instead of raising `TypeError`.
2. **Unhandled `http.client.HTTPException`:** Imported and caught `HTTPException` in `main()` alongside `(HTTPError, URLError, OSError, ValueError)`.
3. **Invalid-evidence recall inflation:** Moved `topic_sets[label].add(topic)` to after `_has_valid_span()` succeeds (for `confirmed`, `unclear`, and `excluded`).
4. **Checklist false positives on short excluded/unclear quotes:** Replaced raw substring matching with word-boundary regex `(?<!\w)...(?!\w)` so e.g. excluded `"log"` does not falsely reject `"Catalog website"`.

## Local Tests vs. Mock Tests vs. Real Backend Evaluation

| Test layer | Executed? | What it proves |
|---|---|---|
| Local unit / regression tests (`eval/test_run_eval.py`) | **Yes (21/21 pass)** | Validation logic and edge cases inside `eval/run_eval.py` against synthetic dicts |
| Mock HTTP CLI integration tests (`127.0.0.1` stub) | **Yes (7/7 pass)** | CLI flags, HTTP error/timeout handling, exit codes, and report formatting |
| Real backend API evaluation (`eval/run_eval.py --url <real>`) | **No — Pending** | Actual FastAPI/model behavior, latency, `rules_only` fallback rate, and extraction recall |
| Manual semantic, UI, accessibility & privacy review | **No — Pending** | Semantic entailment, editing/approval UX, mobile/keyboard layout, and retention claims |

## Remaining Blockers

- `docs/api-contract.md` is not yet published on `origin/main` (provisional contract must be reconciled once available).
- No backend or frontend implementation exists on `origin/main` yet.
- Manual test plan (`docs/manual-test-plan.md`), user testing (`docs/user-testing.md`), and privacy verification (`docs/privacy.md`) remain unexecuted.
