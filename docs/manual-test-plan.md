# Manual Integration Test Plan

**Status:** Pending running frontend + backend build (`origin/main` currently has no app code).
**Rule:** Use synthetic requests only. Do not paste confidential client data. Save verified evidence with timestamp and build commit under `docs/evidence/`.

Record actual build commit(s) and environment before executing:

- Frontend URL / commit: *(pending)*
- Backend URL / commit: *(pending)*
- Browser / OS / viewport: *(pending)*
- Analysis mode observed (`llm` / `rules_only`): *(pending)*

## Test Matrix

| ID | Area | Test input or action | Expected outcome | Actual outcome | Status | Evidence |
|---|---|---|---|---|---|---|
| MT-01 | Vague client request | Paste `"Build a modern website quickly."` and analyze | Returns deliverable confirmed; flags `style` and `deadline` as unclear and `pages`/`budget` as missing without inventing scope | — | Not run | Pending |
| MT-02 | Label separation | Paste `"Build a 3-page site. Budget ₹20,000. Maybe payments. No logins."` | Separates confirmed (`deliverable`, `pages`, `budget`), unclear (`payments`), excluded (`accounts`), and missing (`deadline`) clearly | — | Not run | Pending |
| MT-03 | Exact quotes & semantic support | Inspect each confirmed item's source quote against the original text | Every confirmed item links to an exact substring quote that genuinely entails the claim (not just keyword overlap) | — | Not run | Pending |
| MT-04 | Hedged & negated wording | Run `"Maybe add online payments."` (`BR-11`) and `"No online payments."` (`BR-16`) | Neither appears as confirmed scope; hedged stays unclear and negated stays excluded | — | Not run | Pending |
| MT-05 | Deliverables checklist accuracy | Review checklist for MT-02 and MT-04 | Checklist includes confirmed deliverables/features only; no excluded, hedged, or invented items appear | — | Not run | Pending |
| MT-06 | Clarification questions | Inspect generated questions for MT-01 (`"Build a modern website quickly."`) | Questions target missing/unclear decisions (`pages`, `budget`, `deadline`, `style`) cleanly without inventing features | — | Not run | Pending |
| MT-07 | Editing generated brief | Edit at least one generated brief field/deliverable text | Edit persists cleanly in UI and draft preview; original source text remains unchanged | — | Not run | Pending |
| MT-08 | Approval reset after editing | Approve the brief, then edit any brief field or text | Approval state resets automatically and requires explicit re-approval before copying/finalizing | — | Not run | Pending |
| MT-09 | Copying the edited brief | Re-approve after MT-08, click copy, and paste into a plain-text editor | Clipboard matches the approved edited brief exactly; nothing is sent automatically | — | Not run | Pending |
| MT-10 | Empty & oversized input | Submit empty/whitespace input, then submit an input exceeding documented max length | Clear inline validation error shown; no unhandled crash or blank screen | — | Not run | Pending |
| MT-11 | API failure, retry & preservation | Disconnect/fail backend request, observe error, then restore backend and retry | Clear error message shown; pasted client request is preserved intact; retry succeeds | — | Not run | Pending |
| MT-12 | Fallback warning (`rules_only`) | Force or trigger `rules_only` mode (e.g., LLM unavailable) | UI displays a visible fallback warning labeling rules-only output and preserves original input | — | Not run | Pending |
| MT-13 | Unicode, emoji & multiline evidence | Run `BR-27` (`"📌 Website for our café.\nBudget: ₹18,000.\nMaybe online payments."`) and `BR-29` (CRLF) | Quotes, `₹` amounts, accented characters (`café`), emoji, and line breaks highlight/match accurately without offset drift | — | Not run | Pending |
| MT-14 | Keyboard navigation | Complete paste → analyze → inspect quotes → edit → approve → copy using keyboard only (`Tab`/`Shift+Tab`/`Enter`/`Space`) | All interactive controls are reachable in logical order with visible focus indicator; no keyboard traps | — | Not run | Pending |
| MT-15 | Mobile layout (375 px) | Open app at `375 px` viewport width and repeat MT-02 flow | No horizontal overflow or clipped text; controls remain legible, tappable, and readable without relying on color alone | — | Not run | Pending |
| MT-16 | Incognito / no auth | Open deployed URL in a fresh incognito window and complete MT-01 flow | Core path works with zero sign-in/accounts; no stale prior request text or console/network errors | — | Not run | Pending |
