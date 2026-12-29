<div align="center">
  <img src="frontend/public/briefready.svg" alt="BriefReady logo" width="72" />
  <h1>BriefReady</h1>
  <h3>Clarify before you build.</h3>
  <p>Turn messy client messages into evidence-backed, versioned project briefs with traceable decisions, dependency analysis, and revocable sharing.</p>
  <p><a href="https://briefready-rose-nu.vercel.app/"><strong>Open BriefReady</strong></a> · <a href="https://briefready-6q2h.onrender.com/health">Backend health</a> · <a href="docs/api-contract.md">API contract</a></p>
</div>

---

## The problem

A client says, “Build a modern website quickly. Maybe add a checkout. No online payments.”

Treating vague wording, tentative features, and explicit exclusions as equally confirmed leads to inaccurate quotes, scope creep, and missed expectations. **BriefReady helps freelancers and clients turn ambiguity into traceable, human-approved decisions before build starts.**

## Workflow lifecycle

```mermaid
flowchart TD
    A["Client message, transcript, or TXT/MD intake"] --> B["FastAPI extraction + evidence validation"]
    B -->|Provider unavailable| C["Labelled rules-only fallback"]
    B --> D["Confirmed · Unclear · Missing · Excluded"]
    C --> D
    D --> E["Clarification questions + dependency/risk graph"]
    E --> F["Readiness gate + Decision Ledger"]
    F --> G["Draft brief & version history"]
    G --> H["What-if sandbox & scope proposals"]
    H --> I{"Human approval"}
    I -->|Changes requested| E
    I -->|Approved| J["Decision receipt · exports · revocable #/s/ share"]
```

## Key features (Implemented)

| Area | Capabilities |
|---|---|
| **Evidence-backed intake** | Pasted text, chat transcript parsing (`POST /intake/parse`), and local `.txt`/`.md` upload (up to 50 KB). Every confirmed or excluded claim links to an exact quote and Unicode code-point offsets. |
| **Hinglish & negation handling** | Rules-mode and provider extraction distinguish confirmed, unclear, excluded, and optional wording (including Hinglish hedges like `"dekh lenge"`, `"ke aas paas"`, `"zaroori nahi"`, and negations like `"abhi nahi chahiye"`). |
| **Multi-round clarification** | Prioritized client questions, multi-round replies, and conflict resolution without silently overwriting confirmed or approved items. |
| **Decision Ledger** | Browser-local, project-isolated event log (`briefready.ledger.v1`) linking stable requirement IDs, quotes, offsets, clarification events, conflict resolutions, approvals, responsibilities, and receipts. |
| **Dependency & scope management** | Interactive dependency graph, graph integrity checks (cycles, dangling/duplicate edges), non-mutating what-if impact sandbox (`POST /impact/sandbox`), and proposed change lifecycle (`Preview → Proposal → Accept as draft / Reject`) with stale-proposal guards. |
| **Readiness & receipts** | Approval readiness checks (`POST /readiness`), structured change packets (`POST /history/change-packet`), and traceable decision receipts (`POST /history/receipt`). Receipts are provenance records, not legal e-signatures. |
| **Version history** | Multi-project workspace with full local version history (no 5-version cap; 4 MB safety guard), immutable approved snapshots, and semantic diffing (e.g., `"3-page"` vs `"3 pages"`, reversed exclusions flagged as conflicts). |
| **Collaboration & sharing** | Server-backed expiring/revocable share links (`#/s/<token>`) with server-side field redaction, client feedback/review (optional self-reported name clearly labelled unverified), and local responsibility tracking (`client` / `freelancer`). Legacy `#/share/` links remain supported with a non-revocable warning. |
| **Professional exports** | Version-stamped Markdown, HTML (escaped), JSON, and PDF/print with **Client-ready / Internal** audience toggle, optional responsibilities section, `DRAFT` watermark on unapproved versions, and historical-version exports. |
| **Requirement traceability & delivery readiness** | Stable `REQ-xxx` IDs linking confirmed requirements to exact client quotes (or `User-edited` markers), linked dependency graph prerequisites, owner assignments, live delivery readiness metrics, and clearly labelled **suggested** acceptance criteria & test scenarios (always marked `not run` — never claimed as executed). Included in **Internal** exports only. |
| **PM interoperability exports** | Collapsible **PM exports** bar generating **CSV Tasks** (RFC 4180 escaped with spreadsheet formula-injection neutralization), **GitHub Issues (`.md`)**, and **Jira Import (`.json`)** — each preserving `REQ-xxx` IDs, evidence quotes, and suggested criteria/tests. |
| **Templates & onboarding** | 7 optional, data-driven project-type templates (Website, E-commerce, Mobile App, SaaS, AI Application, Automation, General Software) plus an isolated 4-step synthetic guided demo. |

## API overview

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/health` | Service health check |
| `GET` | `/version` | Build SHA, provider/model config, feature flags |
| `GET` | `/examples` | Synthetic example requests |
| `POST` | `/analyze` | Structured extraction, evidence offsets, graph, risks, and ranked questions |
| `POST` | `/intake/parse` | Multi-turn chat/transcript parser |
| `POST` | `/readiness` | Approval readiness status and blockers |
| `POST` | `/impact/sandbox` | Non-mutating what-if dependency impact preview |
| `POST` | `/history/change-packet` | Structured Markdown change packet between two versions |
| `POST` | `/history/receipt` | Traceable decision receipt for a version |
| `POST` | `/shares` | Create server-backed redacted share link (returns `token` + private `manage_token`) |
| `GET` | `/shares/{token}` | Fetch redacted public share snapshot |
| `POST` | `/shares/{token}/review` | Submit client review (`approve` / `request_changes`), optional self-reported name & comments |
| `POST` | `/shares/lookup` | Owner lookup using private `manage_tokens` |
| `POST` | `/shares/{id}/extend` | Extend expiry (requires `X-Manage-Token`) |
| `POST` | `/shares/{id}/revoke` | Revoke share and wipe stored snapshot (requires `X-Manage-Token`) |
| `POST` | `/shares/{id}/supersede` | Replace share link (requires `X-Manage-Token`) |

See [docs/api-contract.md](docs/api-contract.md) for schemas and [backend/README.md](backend/README.md) for backend details.

## Storage, privacy & security model

### Browser-local storage (not encrypted at rest, no cross-device sync)
- Projects, version history (`briefready.history.v1`), Decision Ledger (`briefready.ledger.v1`), proposals (`briefready.proposals.v1`), responsibilities (`briefready.responsibilities.v1`), and private share management tokens (`briefready.shareMeta.v1`) stay in browser `localStorage`.
- Deleting a project removes its associated local history, Ledger, proposals, responsibilities, and share metadata **on that device**. Active server-backed shares must be revoked separately if you want to disable existing links.

### Server-backed sharing
- Public share tokens and management tokens use `secrets.token_urlsafe`, stored only as SHA-256 hashes and verified with constant-time `hmac.compare_digest`.
- Hidden fields, quotes, raw transcripts, exclusions, questions, and change history are redacted **server-side** before persistence and response.
- Revoking a share wipes its stored snapshot (`{}`).
- Share links use bearer-link access (no client accounts); anyone with a live `#/s/<token>` link can view the redacted snapshot. Self-reported reviewer names are **not** verified identities.
- Rate limiting is process-local.

### External analysis provider
- Request text sent to `/analyze` may be processed by the configured server-side LLM provider (e.g., Groq/Gemini). When unavailable, BriefReady explicitly labels results as `rules_only` fallback.
- **Do not paste confidential client secrets or regulated data.**

## Run locally (Windows PowerShell)

### 1. Backend (offline rules-only mode)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

$env:LLM_PROVIDER = "groq"
$env:LLM_API_KEY = ""
$env:LLM_BASE_URL = "http://127.0.0.1:1/v1"
$env:PYTHON_DOTENV_DISABLED = "1"
$env:ENABLE_ACCOUNTS = "false"
$env:ENABLE_RESPONSE_CACHE = "false"
$env:ENABLE_SHARES = "true"
$env:VERIFY = "false"
$env:ALLOWED_ORIGINS = "http://localhost:5173"

.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Configure server-side AI providers using the variable names documented in [backend/.env.example](backend/.env.example). Never place API keys in `VITE_*` frontend variables.

### 2. Frontend

```powershell
cd frontend
npm ci --ignore-scripts
$env:VITE_API_BASE_URL = "http://localhost:8000"
npm run dev -- --host localhost --port 5173 --strictPort
```

Open `http://localhost:5173`. See [frontend/.env.example](frontend/.env.example) for client environment variables.

### 3. Tests & production build

```powershell
# Backend
cd backend
.\.venv\Scripts\pytest.exe tests -q

# Frontend QA & build
cd ..\frontend
npm run test:qa
npm run build
```

GitHub Actions CI (`.github/workflows/ci.yml`) runs these checks on pushes to `feat/frontend` / `main` and on pull requests.

## Deployment architecture

| Component | Platform | Config |
|---|---|---|
| Frontend | Vercel (Vite static build) | `frontend/vercel.json`, `npm run build` → `dist/`, env: `VITE_API_BASE_URL` (public) |
| Backend | Render (FastAPI / Uvicorn) | `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, env: `LLM_PROVIDERS`, `LLM_API_KEY` (server-only), `ALLOWED_ORIGINS`, `ENABLE_SHARES=true` |

## Verified test & evaluation results

All automated evaluations below ran locally against the offline `rules_only` fallback (no paid LLM calls required to reproduce).

| Check | Measured result | Notes |
|---|---|---|
| Backend `pytest` | **107 / 107 PASS** | 17 upstream `slowapi` deprecation warnings |
| Frontend `npm run test:qa` | **42 / 42 PASS** | Includes traceability, PM exports, CSV formula safety, `R3-RESIDUAL-01` |
| Evaluator unit tests | **24 / 24 PASS** | `python -m unittest eval/test_run_eval.py` |
| Production build (`vite build`) | **PASS (3.33 s)** | Main JS `449.84 kB` (`113.62 kB` gzip) |
| 30-case strict benchmark (`eval/cases.json`) | **30 / 30 PASS** | `confirmed 47/47`, `unclear 21/21`, `excluded 9/9`, `missing 30/30`, `0` violations |
| 50-case held-out set (`eval/held_out_cases.json`) | **47 / 50 strict** | `0` schema/offset/forbidden-confirmation errors; `confirmed 99/100`, `unclear 6/8`, `excluded 11/11`, `missing 73/73` (mean `12 ms`, p95 `30 ms`). All 6 Hinglish, 7 question-guard, 3 client-question, and prompt-injection cases passed. Three untouched recall misses: `HO-04` (`"online store"`), `HO-37` (`"No rush, whenever it is ready."`), `HO-39` (`"Budget is undecided for now."`). |

## Known limitations & deferred roadmap

- No authenticated user/client accounts or cross-device sync for local projects, Ledger, proposals, or responsibilities.
- Bearer-link sharing model; self-reported reviewer names are unverified.
- Decision receipts provide structured provenance, not legally binding e-signatures.
- Suggested acceptance criteria and test scenarios are generated heuristics marked `not run`; BriefReady does not execute automated tests against delivered client apps.
- Rules-only fallback extraction is intentionally conservative and can miss nuanced context compared to provider-backed analysis.
- **Deferred (not shipped):** PDF/DOCX binary upload, screenshot OCR, browser voice dictation, and native `.docx` export.
- Live hosted backend provider status depends on server-side credentials and upstream provider availability; verify `/version` and `/analyze` after deploying.
- Process-local rate limiting resets on restart and is not shared across replicas.

## Technology stack

- **Frontend:** React 18, Vite 6, Tailwind CSS 4, Framer Motion, Lucide, LZ-String
- **Backend:** Python 3.12+, FastAPI, Pydantic, Uvicorn, SQLite (or Postgres when configured)
- **Testing:** `pytest`, Node.js `node --test`, FastAPI `TestClient`

## License

Licensed under the [MIT License](LICENSE).
