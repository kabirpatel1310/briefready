# Bug Report Template

Copy the template below for each issue found during integration, manual, or evaluation testing. Use synthetic inputs only (no confidential client data).

````markdown
## [BUG-XXX] Short descriptive title

- **Severity:** Blocker | Critical | Major | Minor
- **Area:** Frontend | Backend | Integration / API Contract | Eval | Docs
- **Build commit:** Frontend `<sha>` / Backend `<sha>` (or deployed URL)
- **Mode / Environment:** `llm` | `rules_only` | N/A — Browser/OS/Viewport (e.g. Chrome, 375 px)
- **Related test ID:** e.g. `MT-04` or `BR-16`
- **Reported by / Date (UTC):** `<name>` / `YYYY-MM-DD`

### Input (synthetic only)

```text
<exact pasted request text or API payload>
```

### Reproduction steps

1. <step 1>
2. <step 2>
3. <step 3>

### Expected outcome

<what should happen per docs/api-contract.md or acceptance criteria>

### Actual outcome

<exact observed behavior, HTTP status, quote/offset, or error message>

### Evidence

- Screenshot / log / report path: `<link or filename>`

### Retest status

- **Status:** Open | Fixed (pending retest) | Verified fixed | Won't fix | Deferred
- **Fix commit:** `<sha or pending>`
- **Retested on commit / UTC date:** `<sha / YYYY-MM-DD or pending>`
- **Notes:** <any follow-up or regression check>
````

## Severity Definitions

- **Blocker:** Prevents core judged flow (paste → analyze → review → edit → approve → copy), loses input, or crashes the app.
- **Critical:** Safety/trust violation (e.g., negated/hedged scope confirmed, fabricated quote accepted, secrets/source text leaked).
- **Major:** Wrong classification, broken fallback warning, broken edit/approval reset, or unusable mobile/keyboard path with a workaround.
- **Minor:** Cosmetic layout issue, wording polish, or non-blocking inconsistency.
