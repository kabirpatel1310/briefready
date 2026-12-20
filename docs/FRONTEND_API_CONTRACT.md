# BriefReady Frontend — Backend API Contract & Integration Spec

This document captures the **exact** HTTP request/response contract currently expected by the BriefReady frontend in [`frontend/src/api/briefreadyApi.ts`](../frontend/src/api/briefreadyApi.ts) and [`frontend/src/types/brief.ts`](../frontend/src/types/brief.ts).

> **Status:** `backend/app/`, `backend/tests/`, `docs/`, and `eval/` are currently empty in this repository. No fabricated or mocked responses are used by the frontend client. Once Tiya's FastAPI backend schema is committed, compare it against Section 5 below to resolve any naming or shape differences.

---

## 1. Endpoint Configuration

| Environment Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `"/api"` (in dev via Vite proxy) | Base URL of the FastAPI server (trailing slashes stripped). |
| `VITE_ANALYZE_ENDPOINT` | `"/analyze"` | Path appended to `VITE_API_BASE_URL` (leading slash ensured). |
| `VITE_DEV_PROXY_TARGET` | `"http://127.0.0.1:8000"` | Target used by Vite's dev proxy in `frontend/vite.config.ts`. |

**Important dev proxy note:** `frontend/vite.config.ts` strips the `/api` prefix before forwarding:

```
Frontend fetch:   POST /api/analyze
Proxied to:       POST http://127.0.0.1:8000/analyze
```

If the backend mounts its route at `/api/analyze` instead of `/analyze`, either set `VITE_ANALYZE_ENDPOINT=/api/analyze` with `VITE_API_BASE_URL=http://127.0.0.1:8000` (with CORS enabled), or remove the `rewrite` line from `frontend/vite.config.ts`.

**Timeout:** `30,000 ms` (`30s`) per request, controlled via `AbortController`.

**Production CORS requirement:** When deployed separately (Vercel frontend → Render backend), the backend must allow `POST` requests with `Content-Type: application/json` and `Accept: application/json` from the Vercel origin.

---

## 2. Request Format

```http
POST /analyze HTTP/1.1
Content-Type: application/json
Accept: application/json
```

```json
{
  "request_text": "Build a modern website quickly."
}
```

- `request_text` (`string`, required): Trimmed client request text. Frontend enforces non-empty input and a `maxLength` of `5000` characters on the composer textarea.
- Frontend TypeScript type: `AnalyzeRequestPayload` in `frontend/src/types/brief.ts`.

---

## 3. Accepted Response Formats

The frontend requires **`Content-Type: application/json`** and a JSON **object** containing **at least one** of the following arrays (empty arrays are valid; non-object or missing-all-arrays payloads are rejected):

- `claims` (flat array with explicit `status` field), **OR**
- Grouped arrays: `confirmed`, `unclear`, `missing`, `excluded`.

### Option A — Grouped FastAPI / Pydantic Format (Recommended)

```json
{
  "original_request": "Create a B2B product landing page. Do not include user login.",
  "request_label": "B2B Product Landing Page",
  "analyzed_at": "2026-12-20T10:00:00Z",
  "confirmed": [
    {
      "id": "conf-1",
      "title": "B2B product landing page requested",
      "quote": "B2B product landing page",
      "reason": "Names the core deliverable explicitly.",
      "start_offset": 9,
      "end_offset": 33
    }
  ],
  "unclear": [],
  "missing": [
    {
      "id": "miss-1",
      "title": "Budget range",
      "reason": "No budget constraint provided."
    }
  ],
  "excluded": [
    {
      "id": "exc-1",
      "title": "No user login flow",
      "quote": "Do not include user login",
      "reason": "Explicitly ruled out by client."
    }
  ],
  "brief": {
    "title": "B2B Landing Page — Discovery Brief",
    "confirmed_scope": "B2B product landing page",
    "confirmed_scope_note": "Backed by quote: \"B2B product landing page\".",
    "exclusions_summary": "No user login flow",
    "decisions": [
      {
        "id": "dec-1",
        "label": "Budget range",
        "status": "missing",
        "value": "",
        "placeholder": "To be confirmed"
      }
    ],
    "deliverables": [
      {
        "id": "del-1",
        "label": "B2B product landing page",
        "status": "confirmed",
        "checked": true
      }
    ]
  },
  "client_questions": [
    {
      "id": "q-1",
      "priority": "P1",
      "category": "Budget",
      "question": "What is your approximate budget range?",
      "why": "Bounds design and development scope."
    }
  ]
}
```

### Option B — Flat `claims` Format (Also Supported)

Same top-level envelope, replacing `confirmed` / `unclear` / `missing` / `excluded` with:

```json
{
  "claims": [
    {
      "id": "conf-1",
      "status": "confirmed",
      "title": "Website is requested.",
      "quote": "website",
      "reason": "Names the deliverable.",
      "startOffset": 15,
      "endOffset": 22
    }
  ]
}
```

Valid `status` values (case-insensitive): `"confirmed"`, `"unclear"`, `"missing"`, `"excluded"`.

---

## 4. Field-by-Field Normalization & Fallbacks

| Frontend Field (`AnalysisResult`) | Accepted Backend Aliases | Behavior When Omitted |
| --- | --- | --- |
| `originalRequest` | `originalRequest`, `original_request`, `request_text` | Falls back to the submitted trimmed request text. |
| `requestLabel` | `requestLabel`, `request_label`, `brief.title` | `"Session Analysis — Client Request"` |
| `analyzedAt` | `analyzedAt`, `analyzed_at` | Current ISO timestamp on the client. |
| Claim `title` | `title`, `claim`, `description`, `label` *(grouped only)* | Uses `quote` if present; item skipped if both are empty. |
| Claim `reason` | `reason`, `explanation`, `rationale` *(grouped only)* | For `missing`: `"Not specified in the client request."`, else `""`. |
| Claim `quote` | `quote`, `evidence` *(grouped only)*, `source_quote`, `sourceQuote` | `undefined` (rendered as `"Needs confirmation"`). |
| Claim `startOffset` / `endOffset` | `startOffset` / `start_offset`, `endOffset` / `end_offset` | Exact substring match (then case-insensitive match) in `originalRequest`. |
| `brief` | `brief`, `project_brief` | Derived strictly from extracted claims (no invented requirements). |
| `brief.decisions` | `brief.decisions` | Derived from `unclear` + `missing` claims with empty `value` and `"To be confirmed"` placeholder. |
| `brief.deliverables` | `brief.deliverables`, `deliverables` (accepts strings or objects) | Derived from `confirmed` claims (`status: "confirmed"`, `checked: true`). |
| `brief.confirmedScope` | `brief.confirmedScope`, `brief.confirmed_scope` | Semicolon-joined confirmed claim titles, or `"To be confirmed"`. |
| `brief.exclusionsSummary` | `brief.exclusionsSummary`, `brief.exclusions_summary` | Note: when `excluded` claims exist, UI and copied brief list those claims directly. |
| `questions` | `questions`, `client_questions` | `[]` (empty state rendered). |
| Question `priority` | `P1` / `CRITICAL` / `HIGH` → `P1`; `P3` / `LOW` → `P3`; else → `P2` | Defaults to `P2`. |
| Question `category` | `category`, `tag`, `topic` | `"Clarification"`. |
| Question `question` | `question`, `text`, `prompt` | Item skipped if empty. |
| Question `why` | `why`, `reason`, `rationale` | `""`. |

### Error Response Format

Any non-2xx response triggers the recoverable error screen preserving the user's input. JSON error bodies are inspected for:

1. `detail` (string, or FastAPI/Pydantic validation array/object serialized with `JSON.stringify`)
2. `message` (string fallback)
3. Otherwise displays `HTTP <status> from <url>`

---

## 5. Potential Schema Differences to Check When Tiya's Backend Lands

When the real FastAPI schema is available, verify each of the following:

1. **Endpoint path & HTTP method** — Is it `POST /analyze`, `POST /api/analyze`, `POST /api/v1/analyze`, or another path?
2. **Request body key** — Is it `request_text` or e.g. `text`, `request`, `prompt`, `message`, or `client_request`?
3. **Character limit alignment** — Frontend composer caps input at `5000` chars; verify backend Pydantic `max_length` matches.
4. **Plain string arrays vs. object arrays** — `normalizeClaimArray` currently **skips plain strings** (e.g., `"excluded": ["no login"]`). If the backend returns string arrays for claims, add a string branch in `normalizeClaimArray`.
5. **Claim `label` / `evidence` / `rationale` in flat `claims` mode** — In flat `claims` mode, `normalizeAnalysisResponse` checks `title || claim || description` and `reason || explanation` (slightly narrower than grouped mode's `label` / `evidence` / `rationale`). Align if flat mode uses those keys.
6. **Nested quote/evidence objects** — If the backend returns `evidence: { quote: "...", start: 0, end: 7 }` instead of flat `quote` + `start_offset` / `end_offset`, add mapping for the nested object.
7. **Evidence validation flags** — If the backend returns deterministic verification fields (e.g., `verified: bool`, `quote_matched: bool`, `validation_warnings: list[str]`), decide whether to surface them on claim cards or the workspace status badge.
8. **Missing/excluded empty values** — Verify whether the backend returns `[]` or `null` for empty lists (current code safely handles both `[]` and `null`/`undefined`).
9. **Brief exclusions editing vs. claim-derived exclusions** — Currently, when `excluded` claims exist, `EditableBriefSection` renders the bulleted claims rather than an editable `exclusionsSummary` textarea. Confirm whether users should also be able to add/edit exclusions manually after live analysis.
10. **Timeout & LLM latency** — If real LLM extraction + validation occasionally exceeds `30s`, increase `REQUEST_TIMEOUT_MS` in `briefreadyApi.ts` or adopt async job polling / SSE.
11. **Session privacy / no storage** — Confirm the backend does not log or persist `request_text` beyond the request lifecycle, matching the UI privacy notice.
12. **Auth / rate limiting** — Verify whether the backend sends `429 Too Many Requests` or custom headers; `429` will surface cleanly via the existing HTTP error handler.
13. **P3 question styling** — `ClientQuestionsSection` currently groups `P2` and `P3` under the amber `REFINEMENT` style; confirm whether `P3` needs a distinct visual badge.
14. **Edit toggle expectation** — Inputs in `EditableBriefSection` are always editable, and `Edit` / `Done Editing` toggles a visual focus highlight ring + focuses the title field. Confirm whether inputs should remain directly editable or lock to `readOnly` until `Edit` is clicked.
15. **Multiple identical quotes** — `buildSourceSegments()` matches the first occurrence of `quote` when `start_offset` / `end_offset` are not provided. Returning backend character offsets guarantees exact highlighting when a word appears multiple times in the client request.
