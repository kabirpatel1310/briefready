BriefReady API Contract

Single source of truth for the backend and frontend. Matches feat/backend commit f9b90eb:
clarification parser, up to 10 questions, contradictions on the first analyze call.

1. Hosts and CORS

Local backend:   http://127.0.0.1:8000
Local frontend:  http://localhost:5173
The frontend reads the backend URL from VITE_API_BASE_URL (no trailing slash).
The backend accepts requests only from the origins in ALLOWED_ORIGINS
(comma separated, exact match, no trailing slash).

2. Endpoints

GET  /health    -> 200 {"status":"ok"}
GET  /examples  -> 200 list of 3 items: {"id","title","text"}
POST /analyze   -> 200 AnalyzeResponse
                -> 422 {"error":"message"} for invalid input
                -> 429 {"error":"message"} when rate limited

3. POST /analyze request

{
  "request_text": "1 to 5000 characters",
  "replies": ["optional, max 5 items, each max 3000 characters"],
  "previous": "optional: the raw response from the last /analyze call, unchanged"
}

Clarification lines. The frontend adds answers to request_text as lines in this form:
  Clarification - <topic>: <answer>
Only real answers are sent (never "Not sure", "Not decided" or other skip options).
Topic keys are lowercase with underscores, for example goal, budget, definition_of_done.
The backend marks that topic as confirmed, and the answer text is its quote. The answer
text must appear in request_text, which the frontend guarantees by building it.

replies and previous are used only to find contradictions (the changes list). Replies are
not merged into claims. To update the brief after a reply, the frontend sends the combined
text as request_text with no replies.

4. POST /analyze response

mode:            "llm" or "rules_only"
request_type:    "website", "app", "design" or "other"
completeness:    {"stated": int, "total": int}
claims:          list of Claim, label "confirmed" or "unclear"
excluded:        list of Claim, label "excluded"
missing:         list of {"topic", "importance" ("high"|"medium"|"low"), "reason"}
                 (missing items have no quote)
vague_terms:     list of {"term", "start", "end", "ask"}
questions:       list of Question, up to 10, sorted by priority
brief:           {"title", "fields", "checklist", "exclusions", "needs_clarification"}
changes:         list of Change (empty unless replies or previous were sent, or a
                 clarification line conflicts with a confirmed topic on the same call)
warnings:        list of strings

Claim:
  {"id", "topic", "label", "text", "quote", "start", "end", "reason", "confidence"}
  start and end are character offsets into the analyzed text, end exclusive.
  quote is an exact substring of the analyzed text. Confirmed claims always have one.

Question:
  {"id", "topic", "text", "priority" (int, 1 is highest), "why", "blocks", "scope_impact"}

Change:
  {"topic", "type" ("contradiction"|"update"|"new_info"),
   "old": {"value", "quote"} or null, "new": {"value", "quote"}, "resolution": null}

brief.fields:
  {"name", "value", "status", "quote"}. Only confirmed claims fill a value.
  Everything else is "To be confirmed". The brief builder never calls the LLM.

Topics: deliverable, goal, audience, pages, features, content, style, deadline, budget,
platform, hosting, maintenance, payments, accounts, integrations, definition_of_done,
exclusions.

5. Rules-only mode

If the LLM is unavailable or no key is set, the response is still 200 with mode
"rules_only" and a warning. The frontend shows the amber banner. Results come from
keyword rules, so the LLM path and rules path can differ.

6. Errors

422: invalid input (empty text, over 5000 characters, too many or too long replies).
429: rate limited.
Other failures return a generic {"error": "..."} message, never a stack trace.
The frontend reads "error", then "detail", then "message".

7. Privacy

The anonymous frontend workflow keeps its editing state in memory. Request text
and clarification replies are sent to the backend and may be processed by the
configured analysis provider. Optional account/history and cross-request response
caching are disabled by default; enabling them changes retention behavior. Share
links contain a readable encoded snapshot in the URL fragment. Provider and
hosting retention/logging are not independently verified. Use synthetic or
appropriately anonymized input and see docs/privacy.md for scope and limitations.

8. Keeping this file current

When a backend field changes, update this file in the same pull request.
