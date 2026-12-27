<div align="center">
  <img src="frontend/public/briefready.svg" alt="BriefReady logo" width="72" />
  <h1>BriefReady</h1>
  <h3>Clarify before you build.</h3>
  <p>Turn a vague client message into an evidence-backed project brief before quoting, designing or developing.</p>
  <p><strong>CodeWarriors India 2026 · Round 2 — The Build · Team Two-Factor</strong></p>
  <p><a href="https://briefready-rose-nu.vercel.app/"><strong>Open BriefReady</strong></a> · <a href="https://briefready-6q2h.onrender.com/health">Backend health</a> · <a href="docs/api-contract.md">API contract</a></p>
</div>

---

## The problem

A client says, “Build a modern website quickly. Maybe add a checkout. No online payments.”

What should a freelancer actually quote for? The website is requested, but **modern** and **quickly** are subjective; checkout is tentative; online payments are explicitly excluded. Treating these statements as equally confirmed creates inaccurate estimates, scope creep and unnecessary revisions.

**BriefReady helps freelancers turn ambiguity into decisions, not assumptions.** It supports the conversation before a project is quoted or built; it does not replace the client's agreement.

## Try it in a minute

1. Open the [web app](https://briefready-rose-nu.vercel.app/) and paste a synthetic request, or select an example.
2. Select **Analyze**. Inspect each classification and its supporting evidence.
3. Answer prioritized clarification questions and resolve any conflicting requirements.
4. Review and edit the draft brief and deliverables.
5. Approve the brief, then copy, download, print to PDF or create a read-only share link.

No account is required for the core workflow. Nothing is automatically sent to a client.

### See the difference

Synthetic example:

> Build a 3-page website. Maybe add a checkout. No online payments.

| Classification | Requirement | Evidence / next action |
|---|---|---|
| Confirmed | Website; three pages | `website`, `3-page` |
| Unclear | Checkout | `Maybe add a checkout` — ask whether it is required and what it means. |
| Missing | Budget, deadline and other unstated decisions | Mark as **To be confirmed**; ask the client. |
| Excluded | Online payments | `No online payments` — do not add it to confirmed scope. |

This is an illustrative classification, not a promise that every future analysis will produce identical wording.

## What BriefReady does

| Capability | How it helps |
|---|---|
| **Evidence-backed analysis** | Classifies requirements and shows supporting excerpts from the original request. |
| **Four scope categories** | Separates confirmed, unclear, missing and excluded requirements instead of treating all extracted text as scope. |
| **Prioritized client questions** | Surfaces unresolved decisions and why they matter before quotation or development. |
| **Editable brief and deliverables** | Turns stated scope into a structured draft; unconfirmed fields remain unresolved. |
| **Clarification and conflict handling** | Incorporates answers, compares changes and asks the user to resolve contradictions. |
| **Human approval** | Gates exports on explicit approval; edits invalidate prior approval. |
| **Export and read-only sharing** | Supports clipboard, Markdown download, browser print/PDF and shareable snapshots of the approved brief. |
| **Graceful fallback** | Shows a warning and limited rules-based analysis when the external analysis provider is unavailable. |

## How it works

```mermaid
flowchart TD
    A["Client request + optional clarifications"] --> B["React interface"]
    B --> C["FastAPI · input validation"]
    C --> D["Provider-based extraction"]
    D -->|Unavailable| E["Rules-only extraction"]
    D --> F["Evidence and requirement validation"]
    E --> F
    F --> G["Classify scope · identify missing decisions"]
    G --> H["Deterministic brief · checklist · ranked questions"]
    H --> I["Review, edit and resolve conflicts"]
    I --> J{"User approves?"}
    J -->|Not yet| I
    J -->|Yes| K["Copy · Markdown · print/PDF · share"]
```

The backend validates candidate claims against the analyzed source text and uses code-level classification and validation rules. The structured brief and checklist are assembled from the resulting scope rather than accepting a free-form generated brief as authoritative. Source offsets establish provenance; they do not by themselves prove that a claim is semantically correct. Human review remains essential.

### Technology stack

| Layer | Implementation |
|---|---|
| Frontend | React 18, Vite 6, Tailwind CSS 4, Framer Motion, Lucide |
| Backend | Python, FastAPI, Pydantic, Uvicorn |
| Analysis | Provider-agnostic inference API integration; deterministic fallback, evidence and scope validation |
| Reliability | Input limits, CORS configuration, request timeout and cancellation, rate limiting, in-flight deduplication |
| Evaluation | Python `unittest`, pytest, Node test runner, 30-case synthetic dataset, browser workflow verification |
| Hosting | Vercel frontend, Render backend |

## Quality and verification

**Final local verification — 23 December 2026.** The merged implementation at [`fa8b69e`](https://github.com/kabirpatel1310/briefready/commit/fa8b69eb07e68224aae0467d2d203f7089f4c7d6) matches the independently tested backend/frontend candidate. The evaluator results include the aligned evaluator in this documentation handoff. Local test results do not identify or certify the deployed backend.

| Verification | Result |
|---|---:|
| Backend regression tests | 58/58 passed |
| Frontend regression tests | 13/13 passed |
| Evaluator regression tests | 24/24 passed |
| **Core automated regression total** | **95/95 passed** |
| Original synthetic analysis cases (rules-only; strict automated gate) | 30/30 passed |
| Retained local browser workflow checks, including accessibility improvements | 27/27 passed |
| Vite production build | Passed |

The 30 cases cover vague, hedged, negated, specific and mixed requests, including Unicode and multiline inputs. On the tested candidate, all cases returned valid schemas and exact evidence offsets, with no detected unsupported confirmations under the evaluated checks. Review of the sample also found no unsupported confirmed scope; this is not a general semantic accuracy percentage.

Browser verification exercised edits, approval, actual clipboard and Markdown output, print/PDF text, read-only sharing, stale response handling, clarification, contradiction resolution, failure recovery, keyboard navigation and mobile layout.

An independent local performance comparison made 240 requests using controlled mock-provider timing (including warmups), all with HTTP 200, valid schemas and matching request markers. It did not consistently reproduce the earlier candidate slowdown; these are **not production capacity or real-provider latency measurements**.

See [QA evaluation guide](eval/README.md), [earlier QA findings](docs/qa-report-2026-12-22.md), and [manual test plan](docs/manual-test-plan.md). See the [final Round 2 QA report](docs/qa-final-2026-12-23.md) for fresh local regression results, retained browser/performance evidence and hosted observations.

**Hosted smoke test:** three ordinary synthetic analysis/update requests completed with labelled rules-only fallback. The public review workflow, Unicode highlights, clarification update, edited approval gate, clipboard Markdown, read-only share and targeted extraction fixes were checked successfully. Live AI-provider success and exact deployed backend revision remain unverified.

> **Release status:** GO for final QA integration and the demonstrated fallback workflow. Before submission, verify deployment identity and public PDF/app/repository links, and acknowledge the hosted provider limitation. The build has a bundle-size advisory (531.32 kB minified JS), and backend tests report two lifecycle deprecation warnings.

## Run locally

Prerequisites: Git, Python 3.12 or 3.13, Node.js and npm. The candidate was tested with Python 3.12 and Node.js locally; earlier team tests also used Python 3.13. The following commands use **Windows PowerShell** and assume a clean checkout. Install packages only from the trusted package registries.

### 1. Clone

```powershell
git clone https://github.com/kabirpatel1310/briefready.git
cd briefready
```

### 2. Start the backend (limited offline analysis)

From the repository root:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# Safe local demo defaults; no external provider key is needed.
$env:LLM_PROVIDER = "groq"
$env:LLM_API_KEY = ""
$env:LLM_BASE_URL = "http://127.0.0.1:1/v1"
$env:PYTHON_DOTENV_DISABLED = "1"
$env:ENABLE_ACCOUNTS = "false"
$env:ENABLE_RESPONSE_CACHE = "false"
$env:VERIFY = "false"
$env:ALLOWED_ORIGINS = "http://localhost:5173"

.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

The offline settings are for a clean local demo, not OS-level network isolation. Leave the key blank and use the numeric loopback URL shown here to prevent the known provider path from sending requests externally. To configure provider-based extraction, follow the server-side settings in [backend/.env.example](backend/.env.example). Never place provider keys in frontend variables, the repository, screenshots or test evidence.

Verify the backend at `http://127.0.0.1:8000/health`. Interactive API documentation is available at `http://127.0.0.1:8000/docs`.

### 3. Start the frontend

Open another PowerShell window at the repository root:

```powershell
cd frontend
npm ci --ignore-scripts
$env:VITE_API_BASE_URL = "http://127.0.0.1:8000"
npm run dev -- --host localhost --port 5173 --strictPort
```

Open `http://localhost:5173`. The API connection is configured through `VITE_API_BASE_URL` (the older `VITE_API_URL` is also accepted). The backend must allow the actual frontend origin. Verify with a built-in synthetic example and confirm that the limited fallback mode is visibly labelled.

### 4. Run regression tests

From the repository root, in a local test environment with provider requests disabled or mocked and test-only database paths:

```powershell
# Backend — repeat the local-only settings in this terminal.
$env:LLM_PROVIDER = "groq"
$env:LLM_API_KEY = ""
$env:LLM_BASE_URL = "http://127.0.0.1:1/v1"
$env:PYTHON_DOTENV_DISABLED = "1"
$env:ENABLE_ACCOUNTS = "false"
$env:ENABLE_RESPONSE_CACHE = "false"
$env:VERIFY = "false"
Push-Location backend
.\.venv\Scripts\python.exe -m pytest tests
Pop-Location

# Frontend
npm --prefix frontend run test:qa
npm --prefix frontend run build

# Evaluator — local unit tests, no API requests
python -B -m unittest discover -s eval -p "test_*.py" -v
```

To exercise the 30-case benchmark against the local backend, start with a smoke test and use paced sequential requests:

```powershell
python -B eval/run_eval.py --url http://127.0.0.1:8000 --limit 3 --strict-labels --out eval/smoke-results.md
```

```powershell
python -B eval/run_eval.py --url http://127.0.0.1:8000 --strict-labels --interval 4 --out eval/local-results.md
```

Wait for rate-limit recovery if needed. Inspect the report and manually check the meaning of the source evidence; automated passing results alone are not release approval. Do not load-test a shared production deployment or use real client data for QA.

## API overview

| Method | Route | Purpose |
|---|---|---|
| GET | `/health` | Health status |
| GET | `/examples` | Synthetic example requests |
| POST | `/analyze` | Structured analysis and optional reply/contradiction handling |

The API accepts a request of up to 5,000 characters, with bounded optional replies. It returns claims, exclusions, missing decisions, questions, a draft brief, changes and analysis-mode warnings. The default analyze rate limit is 20 requests per minute; hosting and provider limits may differ.

See the [API contract](docs/api-contract.md) for the request/response schema and [backend guide](backend/README.md) for implementation details.

## Repository map

```text
briefready/
├── frontend/          User interface, workflow and frontend tests
├── backend/           Analysis API, validation and backend tests
├── eval/              Synthetic dataset, evaluator and regression tests
├── docs/              API contract, project decisions and QA evidence
├── design-reference/  Product design references
├── screens/           Design and screen references
├── README.md
└── LICENSE
```

## Privacy, security and limits

- The core workflow is anonymous. Account/history endpoints and cross-request response caching are disabled by default; optional configurations can change storage behavior.
- Client text may be sent to the configured external analysis provider. Provider retention, hosting logs, analytics, backups and production configuration require separate verification.
- Share links encode a read-only snapshot of approved content. Anyone holding the link can read that snapshot; a share link is not a private or access-controlled document.
- Evidence validation, strict schemas, request bounds and rate limiting are safeguards, not a claim that every possible attack or misclassification is prevented.
- Rules-only fallback is intentionally limited. It can miss context or nuance; review all extracted requirements and ask for clarification rather than relying on automated output alone.

**Use synthetic or appropriately anonymized text. Do not paste confidential client messages or secrets.** See [privacy notes](docs/privacy.md) and [limitations](docs/limitations.md).

## From Round 1 to Round 2

The proposal focused on eliminating assumptions before quoting or building. Round 2 turns that concept into a working interface and API with evidence spans, deterministic scope handling, ranked questions, human approval, export/share interactions and a reproducible synthetic QA suite. The team used targeted regression tests to address extraction, evidence, editing and workflow defects discovered during integration.

### Round 3 roadmap

1. **Deeper contradiction tracking:** maintain a clearer history of evolving client decisions, unresolved conflicts and the source evidence behind each change.
2. **Dependency-aware clarification:** refine question ranking and explicitly show which deliverables, timelines or cost decisions each answer unlocks.
3. **Improved export and sharing:** extend the existing approved-brief export and read-only sharing workflow with stronger privacy controls and more flexible client-ready formats.

These are planned refinements to the current workflow, not additional features claimed as shipped.

## Team Two-Factor

| Member | Contribution |
|---|---|
| **Kabir Patel** | Team lead, frontend, integration, deployment and submission coordination |
| **Tiya Rai** | Backend, request analysis, evidence validation, clarification, reliability and backend testing |
| **Harsh Shah** | Synthetic benchmark, evaluator and regression tests, end-to-end QA, accessibility review, documentation and submission evidence |

Built for **CodeWarriors India 2026 — Round 2: The Build**.

Licensed under the [MIT License](LICENSE).

<div align="center">
  <strong>Better requirements. Fewer assumptions. More confident project decisions.</strong>
</div>
