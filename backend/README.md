# BriefReady Backend

FastAPI + Pydantic v2 backend for BriefReady (`POST /analyze`, `GET /health`, `GET /examples`).

## Local Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload --port 8000
```

Swagger docs: `http://localhost:8000/docs`

## Running Tests

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```

## Architecture Summary

1. **Input check (`app/main.py`)**: Caps `request_text` (1–5000 chars) and `replies` (up to 5, max 3000 chars each), strips ASCII control characters while preserving `\r`, `\n`, `\t` for exact character offsets.
2. **Provider-agnostic LLM (`app/llm_client.py`, `app/prompts.py`)**: OpenAI-compatible client supporting Groq, Gemini, and Ollama with `temperature=0`, 20 s timeout, 1 retry, and `<request>` isolation.
3. **Rules-only fallback (`app/fallback_extractor.py`)**: Automatic fallback returning `mode: "rules_only"` with a visible warning whenever the LLM is unconfigured or unreachable.
4. **Quote validator (`app/validator.py`, `app/rules.py`)**: Validates every candidate claim quote against the raw `request_text` (exact match, NFKC/curly-quote normalized match, then `rapidfuzz` >= 90 snap), enforces hedge -> `unclear` and negation -> `excluded` overrides in code, and prevents overlapping spans.
5. **Deterministic brief & ranked questions (`app/missing.py`, `app/brief.py`, `app/priority.py`, `app/questions.py`)**: Builds the brief strictly from confirmed claims (`"To be confirmed"` otherwise) and ranks the top 6 clarifying questions by dependency impact (`importance_weight + 2 * blocked_count`).
6. **Contradiction detection (`app/contradictions.py`)**: Compares client `replies` against `previous` analysis by topic and normalized values (dates, page counts, budgets, exclusions), returning `changes[]` with `resolution: null` for explicit human resolution.
