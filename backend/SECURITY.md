# BriefReady Backend Security Notes

1. **Prompt Injection Isolation**:
   - Untrusted client messages are wrapped in `<request>...</request>` tags in `app/prompts.py`, with any embedded `<request>` or `</request>` tags neutralized before sending to the LLM.
   - `SYSTEM_PROMPT` instructs the model to treat `<request>` strictly as data and ignore instructions inside it.
2. **Code-Enforced Grounding & Scope Protection**:
   - Even if an injection tricks the LLM into returning fabricated or "confirmed" items, `app/validator.py` drops any claim whose quote is absent from `request_text`, and `app/brief.py` deterministically builds the brief without any LLM access.
   - Optional `VERIFY=true` runs a batched second LLM check to downgrade loosely supported claims.
3. **Input Validation & Error Hygiene**:
   - `AnalyzeRequest` enforces 1..5000 chars on `request_text` and max 5 replies of 1..3000 chars.
   - Control characters (`\x00-\x08`, `\x0b`, `\x0c`, `\x0e-\x1f`, `\x7f`) are stripped in `app/main.py`.
   - Validation (422), rate limit (429), and internal (500) handlers return generic JSON `{"error": "..."}` without stack traces.
4. **Abuse & Privacy Controls**:
   - `slowapi` rate-limits `POST /analyze` to `20/minute` per IP.
   - Request text, prompts, and API keys are never logged or printed.
   - No database or disk persistence; SHA-256 response cache lives strictly in memory.
   - API keys reside only in environment variables (`.env` is gitignored).
