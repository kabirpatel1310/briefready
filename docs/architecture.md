# BriefReady architecture

**Status:** Round 2 design, not a claim of deployed behavior. Baseline: Round 1 slides 7 and 9.

1. The freelancer pastes a request in the React UI. FastAPI validates the submitted input.
2. The model proposes candidate claims. Code checks the response shape, compares quotes to the original text, and checks whether wording expresses uncertainty or exclusion. An exact quote is necessary, not sufficient, to support the meaning of a claim.
3. Confirmed claims feed the draft and deliverables. Show uncertain wording, missing decisions, and exclusions separately. Rank open questions without inventing scope.
4. Human review connects the checklist and ranked client questions: inspect the original wording, edit the draft, approve and copy. Nothing is sent automatically.
5. If analysis fails, keep the original input. Verify the actual rules-only behavior and warning before labeling it shipped.

`POST /analyze` is the integration boundary. Use the repository's current `docs/api-contract.md`, maintained by Kabir, rather than editing the contract here.
