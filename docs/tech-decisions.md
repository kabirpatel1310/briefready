# Technical decisions

| Decision | Why | Evidence / status |
|---|---|---|
| React/Vite UI and FastAPI API | Separate UI integration and typed analysis boundary | Planned; record package versions and deployed URLs after verification |
| Model proposes claims; code validates source evidence | Prevent unmatched quotes from becoming confirmed scope | Planned; record unit tests plus API eval on the tested commit |
| Rules-only fallback | Keep a useful review available when inference is unavailable | Planned; verify on a test deployment before claiming |
| No accounts or durable request history | Keep the judged path accessible without sign-in | Planned; confirm actual logs, retention and cache before promising privacy |
| Case data | Use synthetic requests only in eval and recorded demos | 30 drafted; backend owner to review expected topics |

Record final hosting, model ID, provider, exact dependency versions and alternatives only from the connected build. Mark discrepancies from Round 1 explicitly.
