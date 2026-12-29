# Privacy & Data Handling

BriefReady separates **local browser workspace data** from **server-backed sharing** and **external AI analysis**.

## What is saved in your browser (`localStorage`)

To let you resume work, compare versions, and manage share links without requiring an account, the frontend stores the following **unencrypted** in your browser's `localStorage` on this device only:

- Projects and version history (`briefready.projects.v1`, `briefready.activeProject.v1`, `briefready.history.v1`)
- Decision Ledger events (`briefready.ledger.v1`)
- Pending and resolved scope-change proposals (`briefready.proposals.v1`)
- Responsibilities assigned to client or freelancer (`briefready.responsibilities.v1`)
- Private share management tokens (`briefready.shareMeta.v1`) — **never** stored in public URLs or sent to clients
- Legacy share metadata (`briefready.shares.v1`) and sidebar preference (`briefready.sidebarOpen.v1`)

There is **no** automatic cross-device sync, and browser storage is **not encrypted at rest**. Deleting a project clears its local history, Decision Ledger, proposals, responsibilities, and local share-management metadata on this device. Active server-backed share links must be revoked explicitly in **Share Manager**.

## External analysis provider

- When you click **Analyze request**, your text (and any optional clarification replies) is sent to the BriefReady FastAPI backend and may be forwarded to the configured server-side LLM provider (e.g., Groq or Gemini).
- When the external provider is unavailable or disabled, BriefReady falls back to a clearly labelled deterministic `rules_only` mode that makes no external AI calls.
- `/intake/validate-intent` and `/intake/parse` are stateless and do not store raw transcripts on the server.
- **Do not paste confidential client secrets, passwords, API keys, or regulated personal data.**

## Sharing paths & security model

### 1. Server-backed, expiring, revocable shares (`#/s/<token>`) — recommended
- Shares are created via `POST /shares` with explicit per-section and per-field redaction controls applied **server-side** before persistence.
- Both public share tokens and owner management tokens are generated with cryptographically secure randomness (`secrets.token_urlsafe`), stored only as SHA-256 hashes, and verified with constant-time comparison (`hmac.compare_digest`).
- Shares expire automatically after the selected duration (`1h`, `24h`, `7d`, or `30d`).
- Revoking a share (`POST /shares/{id}/revoke` with `X-Manage-Token`) wipes the stored snapshot (`{}`) and causes subsequent public fetches to return HTTP `410 Gone`.
- Share links use a **bearer-link** model (anyone holding a live `#/s/<token>` URL can view the redacted snapshot; there are no authenticated client accounts).

### 2. Legacy URL-embedded links (`#/share/<payload>`)
- Legacy links compress the approved snapshot directly into the URL fragment. They **cannot be revoked**, cannot expire, and do not support server-side client review persistence. Prefer `#/s/<token>` for real client reviews.

## Exports & identities

- Every export format (Markdown, HTML, JSON, Print/PDF) stamps the exact version number, `DRAFT` (with watermark) or `Approved` status, and **Client-ready / Internal** audience selection. Client-ready exports omit internal question rationales and raw exclusion quotes.
- Reviewer names submitted on client share reviews are **self-reported and unverified**. BriefReady does **not** verify reviewer identity.
- **Decision receipts** record requirement provenance, choices, and version references for discussion. They are **not** legally binding e-signatures or legal contracts.

## Known limitations

- No authenticated user/client accounts or cross-device sync.
- Rate limiting is process-local (resets on restart; not shared across replicas).
- Hosting logs, backups, and external LLM provider retention policies require separate operator verification.
