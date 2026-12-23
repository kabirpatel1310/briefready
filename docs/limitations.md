# BriefReady — Known limitations and verification scope

- Exact evidence quotes establish provenance, not semantic entailment. Hedges, negation and complex requirements still need human review.
- Rules-only extraction is intentionally limited. The final hosted checks completed in labelled fallback mode; successful live AI-provider output and quality were not verified.
- The 30-case benchmark is a small synthetic local regression set, not an accuracy percentage on real client input or a guarantee of correctness.
- A pasted client message containing a line beginning with `Clarification - ` may be treated as a deterministic clarification answer.
- Local performance, rate-limit and security tests do not establish deployed capacity, multi-worker behavior, availability or resistance to all attacks. Do not load-test the shared production service.
- Share links contain an encoded snapshot of approved brief data; anyone holding a link can decode and read it. Existing shared copies are not revoked by later edits.
- Provider/hosting retention and deployed configuration are not independently certified. Use synthetic or appropriately anonymized text, not confidential client data.
- Browser coverage is scoped; accessibility and real screen-reader behavior were not exhaustively audited.
- The current production build reports a Vite chunk-size advisory; two FastAPI lifecycle deprecation warnings remain.

See [final QA verification](qa-final-2026-12-23.md) for measured results and remaining release checks.
