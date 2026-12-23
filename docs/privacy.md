# BriefReady — Privacy and security notes

**Use synthetic or appropriately anonymized requests. Do not paste confidential client messages, credentials or secrets.**

The core frontend workflow requires no login and holds the editing session in memory. The request and clarification text are sent to the backend and may be sent to its configured AI analysis provider. The frontend has no persistent browser storage for this workflow in the reviewed implementation. Optional backend account/history and cross-request caching features are disabled by default; enabling them changes retention behavior.

Read-only share links encode the approved brief snapshot in the URL fragment. Anyone with the link can read the included content; links are not private, authenticated or revocable access controls. Previously shared snapshots may remain readable after an edit.

Synthetic local checks covered input validation, authorization boundaries for optional account routes, cache/default behavior, rate limiting and scoped injection/output safety. The final hosted workflow was anonymous and returned labelled fallback results. The deployment's exact configuration, provider retention/training terms, infrastructure logs, analytics, backups and production headers remain unverified. No claim of universal security, encryption at rest or zero retention is made.

Review source evidence and approve before export or sharing. See [final QA](qa-final-2026-12-23.md) and [limitations](limitations.md).
