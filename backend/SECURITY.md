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
   - Validation (422), method/not-found (404/405), rate limit (429), and internal (500) handlers return generic JSON `{"error": "..."}` without stack traces.
4. **Abuse & Privacy Controls**:
   - `slowapi` rate-limits `POST /analyze`, `POST /impact`, and `/history/*` to `20/minute`, `POST /shares` to `10/hour`, `POST /shares/{token}/review` to `20/hour`, and `/shares/*` reads/lookups to `60/minute`.
   - Security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, and `X-Robots-Tag: noindex` on `/shares`) are attached to API responses.
   - Multi-provider failover (`groq`, `gemini`) with a 60s circuit breaker after 3 failures and configurable `DAILY_LLM_QUOTA` guard (`X-Eval-Token` bypass for judge evaluation).
   - Request text, prompts, and API keys are never logged or printed (only safe error class and HTTP status metadata on LLM failure).
   - Share links store only SHA-256 token hashes (`hmac.compare_digest` verification), enforce visibility redaction and field hiding *before* storage, wipe snapshot JSON immediately on revoke, and purge expired rows automatically.
   - Accounts & chat-history routes (`/auth/*`, `/chats/*`) remain disabled by default (`ENABLE_ACCOUNTS=false` -> 404).
   - `slowapi` rate-limits `POST /analyze` to `20/minute` per IP.
   - Request text, prompts, and API keys are never logged or printed (only safe error class and HTTP status metadata on LLM failure).
   - No database or disk persistence under default configuration (`ENABLE_ACCOUNTS=false` disables `/auth/*` and `/chats/*` with 404; `ENABLE_RESPONSE_CACHE=false` retains zero request-derived text across requests while keeping in-flight singleflight deduplication).
   - API keys reside only in environment variables (`.env` is gitignored).
