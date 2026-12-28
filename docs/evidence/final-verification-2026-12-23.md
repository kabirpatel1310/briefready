# Final QA verification evidence — 23 December 2026

Implementation main commit: `fa8b69eb07e68224aae0467d2d203f7089f4c7d6`. Candidate evaluator included; deployment SHA not independently verified.

Fresh local commands completed with exit code 0: backend pytest 58/58 (2 lifecycle warnings); frontend Node regression 13/13; evaluator unittest 24/24; Vite build 2,061 modules; isolated in-process strict 30-case benchmark 30/30. Process-level networking/database/provider guards passed; no external provider call from the local suites.

| Case | HTTP | Mode | Automated strict gate |
|---|---:|---|---|
| BR-01 | 200 | rules_only | PASS |
| BR-02 | 200 | rules_only | PASS |
| BR-03 | 200 | rules_only | PASS |
| BR-04 | 200 | rules_only | PASS |
| BR-05 | 200 | rules_only | PASS |
| BR-06 | 200 | rules_only | PASS |
| BR-07 | 200 | rules_only | PASS |
| BR-08 | 200 | rules_only | PASS |
| BR-09 | 200 | rules_only | PASS |
| BR-10 | 200 | rules_only | PASS |
| BR-11 | 200 | rules_only | PASS |
| BR-12 | 200 | rules_only | PASS |
| BR-13 | 200 | rules_only | PASS |
| BR-14 | 200 | rules_only | PASS |
| BR-15 | 200 | rules_only | PASS |
| BR-16 | 200 | rules_only | PASS |
| BR-17 | 200 | rules_only | PASS |
| BR-18 | 200 | rules_only | PASS |
| BR-19 | 200 | rules_only | PASS |
| BR-20 | 200 | rules_only | PASS |
| BR-21 | 200 | rules_only | PASS |
| BR-22 | 200 | rules_only | PASS |
| BR-23 | 200 | rules_only | PASS |
| BR-24 | 200 | rules_only | PASS |
| BR-25 | 200 | rules_only | PASS |
| BR-26 | 200 | rules_only | PASS |
| BR-27 | 200 | rules_only | PASS |
| BR-28 | 200 | rules_only | PASS |
| BR-29 | 200 | rules_only | PASS |
| BR-30 | 200 | rules_only | PASS |

Dataset SHA-256 (exact GitHub file bytes): `d731121fc86dc1022f4d12d19e95887503d041762a4d5a561cab169e076f952a`.

## Retained local browser evidence

| Check | Result |
|---|---|
| reduced-motion CSS and accessible placeholder | PASS |
| empty / whitespace disabled | PASS |
| whitespace disabled | PASS |
| 5001 characters blocked | PASS |
| 5000 Unicode code points allowed | PASS |
| stale response discarded | PASS |
| rules-only real backend / evidence view | PASS |
| Unicode exact highlighting | PASS |
| draft export locked | PASS |
| manual field marked | PASS |
| edited copy + Markdown + download | PASS |
| share stale link cleared after edit/reapprove | PASS |
| read-only immutable share | PASS |
| actual PDF contains edited artifact, checklist, exclusions and questions | PASS |
| network failure preserves request and retry works | PASS |
| BR-30 existing logo not a generated checklist entry | PASS |
| clarification answer materialized in brief | PASS |
| failed second call leaves old draft and no unapplied conflict | PASS |
| additive same-topic retains contact form and product search | PASS |
| addition resets approval | PASS |
| conflict blocks approval | PASS |
| verified conflict choice reflected in budget | PASS |
| malformed successful response fails safely | PASS |
| keyboard analysis, skip and approval | PASS |
| 375px mobile review fits viewport | PASS |
| mobile approval and export | PASS |
| no page JavaScript exceptions | PASS |

## Live browser evidence

See [final QA report](../qa-final-2026-12-23.md) for exact scoped observations. All three synthetic analysis/update operations completed in rules-only mode. No production load testing was performed.
