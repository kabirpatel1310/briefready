<div align="center">
  <img src="frontend/public/briefready.svg" alt="BriefReady logo" width="80" />
  <h1>BriefReady</h1>
  <h3>Clarify before you build.</h3>
  <p>From messy client conversations to evidence-backed, versioned and human-approved project briefs.</p>
  <p><strong>CodeWarriors India 2026 · Round 3 Finals · Team Two-Factor</strong></p>
  <p><a href="https://briefready-rose-nu.vercel.app/"><strong>Launch live demo</strong></a> · <a href="https://briefready-6q2h.onrender.com/health">Backend health</a> · <a href="https://briefready-6q2h.onrender.com/version">Deployment status</a> · <a href="docs/api-contract.md">API contract</a></p>
  <img alt="License MIT" src="https://img.shields.io/badge/license-MIT-blue" />
  <img alt="Frontend React" src="https://img.shields.io/badge/frontend-React-087EA4" />
  <img alt="Backend FastAPI" src="https://img.shields.io/badge/backend-FastAPI-009688" />
</div>

## Why BriefReady?

Freelancers often receive incomplete requirements, contradictory follow-up messages and uncertain deadlines. Treating every sentence as agreed scope creates avoidable rework and inaccurate quotations.

BriefReady separates what the client actually said from what still needs a decision. It connects each requirement to evidence, ranks clarification questions, tracks changes across versions and keeps approval under human control.

## Try it in two minutes

Open the [live application](https://briefready-rose-nu.vercel.app/) — no account is required for the core workflow.

```text
Build a four-page website for a photography studio with a gallery and contact form.
Budget ₹30,000. Deadline two weeks. No login or online payments.
```

1. Analyze the request and review confirmed requirements and exclusions.
2. Answer the ranked clarification questions or leave unknown decisions open.
3. Inspect the dependency graph, evidence and readiness blockers.
4. Add a follow-up: `Change the deadline to three weeks.` Compare versions and resolve the change explicitly.
5. Review the editable brief, approve when appropriate, and export or create a revocable share link.

## Three Round 3 promises

| Promise | Delivered workflow |
|---|---|
| Requirement history and change tracking | Version timeline, semantic comparison, explicit conflict resolution, decision ledger and receipts |
| Dependency and scope impact | Interactive graph and table view, ranked questions, critical path, qualitative cost/time/complexity impact, non-mutating what-if preview |
| Professional handoff | Approval readiness, version-bound exports, draft watermark, client-ready/internal views, expiring and revocable sharing, client feedback |

## Product workflow

```mermaid
flowchart TD
    A[Text / transcript / document / voice] --> B[Analyze request]
    B --> C[Evidence validation]
    C --> D[Confirmed / unclear / excluded / missing]
    D --> E[Ranked clarification questions]
    E --> F[Dependency graph and scope impact]
    F --> G[Editable brief and version history]
    G --> H{Human approval}
    H -->|Clarify or revise| E
    H -->|Approve| I[Versioned handoff and decision receipt]
    G --> J[Watermarked draft export]
    I --> K[Exports and revocable sharing]
```

## Features

| Capability | What it does |
|---|---|
| Flexible intake | Paste messages, parse chat transcripts, upload PDF/DOCX/TXT/MD/CSV documents or use supported browser voice dictation; review extracted text before analysis |
| Evidence grounding | Source quotes and Unicode character offsets; distinguish confirmed facts, uncertain wording and explicit exclusions |
| Language handling | English and supported Hinglish expressions, hedges, negations, budgets and deadlines |
| Clarification | Prioritize missing decisions and avoid silently treating suggestions as agreed scope |
| Version history | Compare snapshots, resolve conflicts and preserve earlier decisions |
| Decision ledger | Trace requirement evidence, changes, approvals and receipts in the local workspace |
| Dependencies | Interactive graph, accessible table view, cycle prevention and qualitative scope impact |
| What-if sandbox | Preview changes without modifying the saved brief; accept or reject proposals explicitly |
| Readiness gate | Surface unresolved decisions and conflicts; explicit acknowledgment for supported approval overrides |
| Traceability | Stable requirement IDs, linked evidence, owners, suggested acceptance criteria and test scenarios marked not run |
| Handoffs | Track client/freelancer responsibilities and due dates |
| Exports | PDF via print, HTML, Markdown, JSON; internal PM exports for CSV tasks, GitHub Issues Markdown and Jira JSON |
| Sharing | Expiring, revocable, redacted server-backed links and client review; legacy links clearly distinguished |
| Templates | Seven optional project categories and a synthetic guided demo |

## Architecture

```mermaid
flowchart LR
    U[User browser] --> F[React / Vite frontend]
    F --> L[(Browser localStorage)]
    F -->|HTTPS JSON / document intake| B[FastAPI backend]
    B --> P[Configured AI provider]
    P --> V[Evidence validation]
    B -->|Provider unavailable| R[Rules-only extraction]
    R --> V
    V --> G[Requirements / graph / questions]
    G --> F
    B --> S[(Server share storage)]
    F --> X[Versioned exports]
```

The backend validates extraction results and provides a clearly labelled rules-only fallback when AI analysis is unavailable. The frontend manages the interactive workspace, review and export experience. Provider credentials remain server-side.

## Final-round testing and evidence

Results below are scoped to the runs reported on 29 December 2026; they are not a claim that every possible input or deployment is defect-free.

| Check | Result | Scope |
|---|---:|---|
| Independent integrated regression suite | 191/191 | Earlier integrated candidate `0c01046` |
| Independent rules-only benchmark | 130/130 | Same integrated candidate |
| v4 remediation regression suite | 197/197 | Team-reported local candidate |
| v4 rules-only benchmark | 130/130 | Team-reported local candidate |
| Latest backend regression | 129/129 | Team-reported `10cbcfd` |
| Evaluator unit tests | 24/24 | Latest backend report; 14 subtests also passed |
| Clarification benchmark | 40/40 | Latest backend report |
| Dependency cycle audit | 0 cycles / 80 prompts | Latest backend report |
| Production smoke test | Passed | User-provided browser and `/version` screenshots after redeployment of `d1e30bc` |

These are separate, overlapping test runs, not additive totals. Offline benchmark results measure rules-only behavior, not general AI accuracy.

```mermaid
xychart-beta
    title "Latest backend report: passed versus tested"
    x-axis [Backend, Evaluator, Clarification, Cycle-free]
    y-axis "Cases" 0 --> 140
    bar [129, 24, 40, 80]
    line [129, 24, 40, 80]
```

The final production smoke test showed the updated AI configuration, no recorded provider error, no fallback warning, correct login/payment exclusions and no circular dependency warning for the photography example. This is screenshot-based evidence, not an independently rerun full production suite.

## Technology stack

- Frontend: React, Vite, Tailwind CSS, Framer Motion, Lucide.
- Backend: Python, FastAPI, Pydantic, Uvicorn; SQLite or configured Postgres for server-backed storage.
- Deployment: Vercel frontend and Render backend.
- Quality assurance: pytest, Node.js test runner, evaluator benchmarks and browser workflow checks.

## Run locally

Clone the repository and open two terminals in its root. Use Python 3.11+ and a Node.js version compatible with the frontend package requirements.

**Backend (Windows PowerShell, offline rules-only mode):**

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

Use a clean environment without provider-specific credentials for offline tests. For live AI, follow [backend/.env.example](backend/.env.example) and configure a supported model and valid key server-side. Never commit credentials or put them in `VITE_*` variables.

**Frontend (second terminal):**

```powershell
cd frontend
npm ci --ignore-scripts
$env:VITE_API_BASE_URL = "http://localhost:8000"
npm run dev -- --host localhost --port 5173 --strictPort
```

Open `http://localhost:5173`. See [frontend/.env.example](frontend/.env.example).

**Tests (from repository root):**

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest tests -q
cd ..
backend\.venv\Scripts\python.exe -m unittest discover -s eval -p "test*.py"
cd frontend
npm run test:qa
npm run build
```

## API overview

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health`, `/version`, `/examples` | Health, deployment diagnostics and examples |
| POST | `/analyze` | Extraction, evidence, questions and dependencies |
| POST | `/intake/parse`, `/intake/document` | Transcript and document intake |
| POST | `/readiness` | Readiness and approval blockers |
| POST | `/impact/sandbox` | Non-mutating impact preview |
| POST | `/history/change-packet`, `/history/receipt` | Change packets and decision receipts |
| POST | `/shares` | Create a redacted share |
| GET | `/shares/{token}` | Retrieve a shared snapshot |
| POST | `/shares/{token}/review` | Client review |

See the [API contract](docs/api-contract.md) and [backend documentation](backend/README.md) for more details.

## Privacy and limitations

- Local projects, ledger and history use browser storage, which is not encrypted at rest or synchronized across devices.
- Analysis text may be processed by the configured external AI provider. Supported browser voice recognition may also use external processing. Do not submit confidential or regulated data.
- Document intake requires extractable text; scanned-image OCR and native DOCX export are not shipped.
- Server-backed shares use bearer links with expiry and revocation; anyone holding a valid link can access its redacted snapshot. Legacy links are not revocable. Deleting a local project does not automatically revoke server shares.
- Reviewer names are self-reported, not verified identities. Receipts are provenance records, not legal signatures.
- Suggested acceptance criteria and tests are not executed against client applications. Scope impact is qualitative, not a binding estimate.
- Provider availability, quotas and process-local rate limits can affect hosted AI analysis; fallback is labelled explicitly. No authenticated accounts are required for the deployed core workflow.

## Repository guide

| Path | Purpose |
|---|---|
| `frontend/` | Interactive product and frontend regression tests |
| `backend/` | API, extraction, validation, graph, sharing and backend tests |
| `eval/` | Reproducible benchmarks and evaluator tests |
| `docs/` | API contract, QA evidence and project documentation |
| `.github/workflows/` | Continuous integration |

## Team Two-Factor

| Member | Contribution |
|---|---|
| [Kabir Patel](https://github.com/kabirpatel1310) | Team lead, frontend, product integration and deployment |
| [Tiya Rai](https://github.com/Tiya695) | Backend, extraction, validation, dependency logic and provider reliability |
| [Harsh Shah](https://github.com/Harshshah931) | Independent QA, regression evaluation, integration verification and documentation |

Built for CodeWarriors India 2026 — Round 3 Finals.

## License

[MIT License](LICENSE).

---

<div align="center"><strong>Make the scope clear before the work begins.</strong><br/><a href="https://briefready-rose-nu.vercel.app/">Try BriefReady</a></div>
