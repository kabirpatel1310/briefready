# BriefReady — Round 3 Phase 8 QA Progress Report

| Metadata | Details |
|---|---|
| QA owner | Harsh Shah |
| Team | Two-Factor |
| Event | CodeWarriors India 2026 |
| Baseline date | 28 December 2026 |
| Tested branch | `feat/frontend` |
| Tested revision | [`3ff4645`](https://github.com/kabirpatel1310/briefready/commit/3ff464544a447d637f67cd676f1ff0ff2f11ec63) |
| QA status | **ONGOING — awaiting remediation and regression testing** |
| Release recommendation | **HOLD** |

## 1. QA contribution and scope

Harsh Shah coordinated the independent acceptance review, regression execution, browser workflow testing, defect triage and evidence handoff for the combined frontend/backend revision. Initial testing is complete; remediation verification and final release qualification remain pending.

Testing used local Linux Chromium, synthetic inputs and deterministic rules-only analysis. Both application components were pinned to the same revision. All 166 source files matched the baseline; no application source changes, commits or pushes were made during the audit.

## 2. Results

| Suite | Result |
|---|---|
| Backend regression | 75/75 passed |
| Frontend regression | 25/25 passed |
| Evaluator regression | 24/24 passed |
| Existing regression total | 124/124 passed |
| Original strict evaluation | 29/30 passed |
| Production build | Passed |
| Source integrity | 166/166 matched |

| Acceptance checklist status | Count |
|---|---:|
| Passed | 132 |
| Failed | 31 |
| Blocked | 5 |
| Not tested | 3 |
| Total | 171 |

The 31 failed checks map to 22 distinct findings: 2 critical, 8 high, 10 medium and 2 low. Checklist rows are not interchangeable with regression tests; some are observations rather than functional acceptance passes.

## 3. Findings register

All findings below were recorded against the tested baseline. Their remediation status is **awaiting verification**, not a claim that they remain present in newer revisions. Owners are suggested triage assignments.

| ID | Severity | Suggested owner | Observed finding | Required outcome |
|---|---|---|---|---|
| Q01 | Critical | Kabir + Tiya | Reload during unresolved deadline conflict drops the choice; approved JSON contains both dates. | Preserve unresolved state and require one authoritative decision. |
| Q02 | Critical | Tiya + Kabir | Contradictory payment instructions appear as both confirmed and excluded in approved output. | Detect contradiction and prevent inconsistent approval. |
| Q03 | High | Kabir + Tiya | Approval succeeds despite five readiness blockers. | Enforce consistent approval rules or explicitly distinguish advisory gaps. |
| Q04 | High | Kabir | Pending proposal crosses project boundaries; rejection is recorded in the wrong Ledger; deleted project proposal remains visible. | Isolate proposals and decisions by project. |
| Q05 | High | Kabir | Print/PDF ignores audience and responsibility settings; internal reasons remain in client output and selected duties are missing. | Apply consistent export visibility and responsibility selections. |
| Q06 | High | Tiya + Kabir | Inserted template questions become confirmed scope, including CMS, blog, payments and platform choices. | Keep unanswered prompts outside confirmed requirements. |
| Q07 | High | Tiya | A website request excluding login also excludes the website. BR-17 is the strict evaluation miss. | Preserve the requested deliverable and scope negation correctly. |
| Q08 | High | Kabir | Reload drops displayed missing decisions from 6 to 0 and exclusions from 1 to 0; permanent data loss not established. | Restore evidence and readiness counts consistently. |
| Q09 | High | Kabir | Timeline newer-choice resolution shows both dates and disagrees with editor approval state. | Synchronize timeline choices, evidence and approval. |
| Q10 | High | Kabir + Tiya | Approved resolved version has a Ledger decision but its receipt contains no explicit resolutions. | Include the actual resolution and supporting evidence in the receipt. |
| Q11 | Medium | Kabir | Read-only reloads create extra versions without edits. | Create versions only for meaningful changes. |
| Q12 | Medium | Kabir | Pending proposals disappear on reload while proposal events remain. | Persist pending work or clearly disclose temporary behavior. |
| Q13 | Medium | Kabir | A 12,496-byte valid-size text file loses its last 496 characters before preview without warning. | Preserve text or explicitly warn/reject before truncation. |
| Q14 | Medium | Tiya | Later scope reversals are not reconciled; optional-to-compulsory blog remains unclear. | Resolve or flag changed intent explicitly. |
| Q15 | Medium | Tiya | Flexible deadline is also assigned to budget in graph; generic maps miss prerequisite edge. | Correct evidence association and map dependency mapping. |
| Q16 | Medium | Tiya | Direct history API checks without prior snapshot alter three exact prior quote spans; all seven match when prior snapshot is supplied. | Preserve exact provenance or require sufficient prior context. |
| Q17 | Medium | Kabir | Frontend helper flags equivalent blue/blue style and three-week wording as conflicts. | Align frontend and backend semantic normalization. |
| Q18 | Medium | Kabir | Frontend helper restores checklist without field, or drops earlier exclusion. | Restore all related brief structures consistently. |
| Q19 | Medium | Kabir | Draft receipt remains visible after approval until regeneration. | Refresh or mark stale receipts. |
| Q20 | Medium | Harsh + Kabir | Privacy guide describes outdated storage and sharing behavior. | Document actual browser persistence, draft exports and revocable server-backed shares. |
| Q21 | Low | Kabir | Landing page overflows by 6 px at 320 px viewport. | Eliminate document-level horizontal overflow. |
| Q22 | Low | Kabir | Controlled graph responses show duplicate and dangling edges without specific UI warnings. | Surface detected integrity issues in graph/table UI. |

Q16 is a direct API finding; Q17–Q18 are helper-level findings; Q22 uses controlled local response fixtures, not naturally observed malformed graphs. Q20 is a documentation discrepancy. These distinctions must be retained during retesting.

## 4. Positive verification

- Guest workflow, clarification updates and responsibility persistence worked in sampled scenarios.
- Private sharing respected tested hidden-field selections, delivered reviewer feedback and supported revocation.
- Sampled Markdown, HTML and JSON downloads preserved selected version, approval status and audience.
- Nine of ten dependency fixtures passed; D8 requires follow-up.
- No unexpected HTTP 500 responses or uncaught page exceptions were observed in the recorded local browser run. Expected invalid/revoked-link responses were not counted as application failures.

## 5. Evidence and limitations

The detailed internal evidence handoff consists of `BriefReady-Phase8-QA-3ff4645.pdf` (29 pages) and `BriefReady-Phase8-Evidence-3ff4645.zip` (screenshots, logs, exports and test matrix). This Markdown file is the repository-facing summary; the evidence archive is maintained separately and is not included by this commit.

Blocked interactions: manual graph edge editing, historical print, historical audience selection, native PDF filename verification and deletion of a previously persisted proposal. Hosted deployment, live analysis provider and native Windows/alternate browser coverage were not tested. External assets were intentionally blocked in the local run. No production reliability or capacity claim is made.

## 6. Ongoing QA plan

- [x] Verify pinned source revision and complete initial regression/build checks.
- [x] Execute local acceptance workflows and document findings.
- [x] Prepare detailed QA report and evidence handoff.
- [ ] Receive remediation status and updated combined commit from Kabir and Tiya.
- [ ] Retest Q01–Q22, prioritizing critical and high findings.
- [ ] Update privacy and limitations documentation in coordination with the team.
- [ ] Rerun regression suites, strict evaluation and production build.
- [ ] Verify final browser workflows and deployed revision.
- [ ] Record final release verdict with supporting evidence.

**Release gate:** resolve and independently verify critical approval inconsistencies and high-priority integrity defects before recommending release. Any remaining limitations require explicit team review. This report is a historical baseline, not final release approval.
