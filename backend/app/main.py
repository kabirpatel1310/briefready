"""FastAPI application entrypoint for BriefReady backend."""

from contextlib import asynccontextmanager
import logging
import os
import re
from typing import Any, Literal, Optional

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Header, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.auth import (
    AuthResponse,
    ChatCreateRequest,
    ChatRecord,
    ChatUpdateRequest,
    LoginRequest,
    ProfileUpdateRequest,
    SignupRequest,
    UserProfile,
    authenticate_user,
    create_user,
    create_user_chat,
    delete_user_account,
    delete_user_chat,
    get_user_by_id,
    init_auth_db,
    list_user_chats,
    revoke_token,
    update_user_chat,
    update_user_profile,
    verify_token,
)
from app.brief import build_brief
from app.intake_docs import (
    DocumentExtractResponse,
    DocumentExtractionError,
    MAX_UPLOAD_BYTES,
    extract_document,
)
from app.cache import ResponseCache
from app.clarifications import (
    merge_clarifications,
    parse_clarification_claims,
    remap_claims_to_clean_text,
    strip_clarification_lines_with_map,
)
from app.contradictions import detect_changes, detect_intra_request_conflicts
from app.coverage import compute_requirement_coverage
from app.deps.graph import build_dependency_graph
from app.deps.impact import build_critical_path, compute_change_impact, evaluate_risks
from app.deps.sandbox import ImpactSandboxRequest, ImpactSandboxResponse, preview_impact_sandbox
from app.fallback_extractor import extract_rules_claims
from app.history.diff import apply_resolutions, diff_snapshots
from app.history.models import (
    HistoryApplyRequest,
    HistoryApplyResponse,
    HistoryDiffRequest,
    HistoryDiffResponse,
)
from app.history.packets import (
    ChangePacketRequest,
    ChangePacketResponse,
    HistoryReceiptRequest,
    HistoryReceiptResponse,
    IntakeParseRequest,
    IntakeParseResponse,
    build_change_packet,
    build_decision_receipts,
    parse_chat_intake,
)
from app.intent import InputIntentResult, IntentValidateRequest, classify_input_intent
from app.llm_client import (
    LLMUnavailable,
    call_json,
    call_json_with_meta,
    get_llm_status,
    is_verify_enabled,
    verify_confirmed_claims,
)
from app.missing import compute_completeness, detect_request_type, find_missing_topics
from app.models import (
    AnalyzeRequest,
    AnalyzeResponse,
    Brief,
    Change,
    Claim,
    Completeness,
    ImpactRequest,
    ImpactResponse,
    ReadinessRequest,
)
from app.prompts import SYSTEM_PROMPT, build_user_prompt
from app.questions import build_questions
from app.readiness import ReadinessSummary, compute_readiness
from app.rules import scan_vague_terms
from app.shares.store import (
    MAX_SHARE_PAYLOAD_BYTES,
    ShareCreateRequest,
    ShareExtendRequest,
    ShareLookupRequest,
    ShareReviewRequest,
    ShareSupersedeRequest,
    create_share,
    extend_share,
    fetch_share_by_token,
    init_share_store,
    lookup_shares,
    purge_expired_shares,
    revoke_share,
    submit_share_review,
    supersede_share,
)
from app.validator import validate_claims

_DEFAULT_CALL_JSON = call_json
load_dotenv()

_APP_LOGGER = logging.getLogger("briefready")
if not _APP_LOGGER.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("%(levelname)s %(name)s: %(message)s"))
    _APP_LOGGER.addHandler(_handler)
_APP_LOGGER.setLevel(logging.INFO)

# Strip ASCII control characters except \t, \n, \r so line-ending offsets stay exact.
_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")

EXAMPLES: list[dict[str, str]] = [
    {
        "id": "ex1",
        "title": "Vague website",
        "text": "Build a modern website quickly.",
    },
    {
        "id": "ex2",
        "title": "Hedged checkout",
        "text": "Build a 3-page website. Maybe add a checkout.",
    },
    {
        "id": "ex3",
        "title": "Excluded payments",
        "text": "Create a web app. No online payments and no user accounts.",
    },
]


def _parse_allowed_origins() -> list[str]:
    raw = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173")
    origins = [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]
    return origins or ["http://localhost:5173"]


def _strip_control_chars(text: str) -> str:
    return _CONTROL_CHARS_RE.sub("", text)


def _is_rate_limit_enabled() -> bool:
    return os.getenv("RATE_LIMIT_ENABLED", "true").strip().lower() in ("1", "true", "yes", "on")


def _is_accounts_enabled() -> bool:
    # Disabled by default to honor zero-storage / no-accounts privacy guarantees.
    return os.getenv("ENABLE_ACCOUNTS", "false").strip().lower() in ("1", "true", "yes", "on")


def _is_shares_enabled() -> bool:
    return os.getenv("ENABLE_SHARES", "true").strip().lower() in ("1", "true", "yes", "on")


def _is_response_cache_enabled() -> bool:
    # Disabled by default so request-derived quotes/briefs are never retained across requests.
    return os.getenv("ENABLE_RESPONSE_CACHE", "false").strip().lower() in ("1", "true", "yes", "on")


def _require_accounts_enabled() -> None:
    if not _is_accounts_enabled():
        raise HTTPException(
            status_code=404,
            detail="Account and history endpoints are disabled under zero-storage privacy policy.",
        )


def _require_shares_enabled() -> None:
    if not _is_shares_enabled():
        raise HTTPException(
            status_code=404,
            detail="Share endpoints are currently disabled.",
        )


@asynccontextmanager
async def _lifespan(_app: FastAPI):
    if _is_shares_enabled():
        init_share_store()
        purge_expired_shares()
    if _is_accounts_enabled():
        init_auth_db()
    yield


limiter = Limiter(key_func=get_remote_address, enabled=_is_rate_limit_enabled())
response_cache = ResponseCache(max_size=512, llm_ttl_seconds=300, rules_ttl_seconds=60)

app = FastAPI(
    title="BriefReady API",
    description="Evidence-backed project requirement analyzer.",
    version="0.3.0",
    lifespan=_lifespan,
)
app.state.limiter = limiter

app.add_middleware(GZipMiddleware, minimum_size=800)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_parse_allowed_origins(),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Accept", "Authorization", "X-Manage-Token", "X-Eval-Token"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault("Cache-Control", "no-store")
    if request.url.path.startswith("/shares"):
        response.headers.setdefault("X-Robots-Tag", "noindex")
    return response


def _extract_bearer_token(authorization: Optional[str]) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        return ""
    return authorization.split(" ", 1)[1].strip()


def get_current_user(authorization: Optional[str] = Header(default=None)) -> UserProfile:
    _require_accounts_enabled()
    token = _extract_bearer_token(authorization)
    user_id = verify_token(token)
    if user_id is None:
        raise HTTPException(status_code=401, detail="Authentication required.")
    user = get_user_by_id(user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="Session expired or user removed.")
    return user


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
    errors = exc.errors()
    message = errors[0].get("msg", "Invalid request input.") if errors else "Invalid request input."
    return JSONResponse(status_code=422, content={"error": message})


@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(_request: Request, _exc: RateLimitExceeded) -> JSONResponse:
    return JSONResponse(
        status_code=429,
        content={"error": "Rate limit exceeded. Please wait a minute and try again."},
    )


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(_request: Request, exc: StarletteHTTPException) -> JSONResponse:
    detail = exc.detail if isinstance(exc.detail, str) else "Request failed."
    return JSONResponse(status_code=exc.status_code, content={"error": detail})


@app.exception_handler(Exception)
async def generic_exception_handler(_request: Request, _exc: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=500,
        content={"error": "Unable to process request right now."},
    )


def _extract_and_validate(
    text: str,
    *,
    eval_token: Optional[str] = None,
) -> tuple[Literal["llm", "rules_only"], list[Claim], list[Claim], list[str]]:
    """Run LLM extraction + quote validation, falling back to rules_only on LLMUnavailable."""
    warnings: list[str] = []
    mode: Literal["llm", "rules_only"] = "llm"

    try:
        if call_json is not _DEFAULT_CALL_JSON:
            llm_raw = call_json(SYSTEM_PROMPT, build_user_prompt(text))
            failover_provider = None
        else:
            llm_raw, failover_provider = call_json_with_meta(
                SYSTEM_PROMPT, build_user_prompt(text), eval_token=eval_token
            )
        if failover_provider:
            warnings.append(f"Used backup AI provider ({failover_provider}).")
        raw_claims = llm_raw.get("claims", [])
        if not isinstance(raw_claims, list):
            raise LLMUnavailable("Invalid claims payload from LLM.")
    except LLMUnavailable as exc:
        _APP_LOGGER.warning("AI fallback triggered (mode=rules_only): %s", exc)
        mode = "rules_only"
        raw_claims = extract_rules_claims(text)
        warnings.append("AI analysis unavailable. Showing rule-based fallback results.")

    claims, excluded, val_warnings = validate_claims(text, raw_claims)
    warnings.extend(val_warnings)

    # If LLM returned 0 usable claims on non-trivial text and dropped them, supplement safely?
    # Keep strict: missing topics will surface in missing[] and questions[].

    if mode == "llm" and is_verify_enabled():
        confirmed = [c for c in claims if c.label == "confirmed"]
        if confirmed:
            try:
                verdicts = verify_confirmed_claims(text, confirmed)
                downgraded = 0
                updated_claims: list[Claim] = []
                for claim in claims:
                    if claim.label == "confirmed" and verdicts.get(claim.id) is False:
                        downgraded += 1
                        updated_claims.append(
                            claim.model_copy(
                                update={
                                    "label": "unclear",
                                    "reason": f"Verification pass flagged insufficient evidence ({claim.reason})",
                                    "confidence": round(min(claim.confidence, 0.65), 2),
                                }
                            )
                        )
                    else:
                        updated_claims.append(claim)
                claims = updated_claims
                if downgraded:
                    warnings.append(
                        f"Verification pass downgraded {downgraded} unsupported claim(s) to unclear."
                    )
            except LLMUnavailable:
                warnings.append("Verification pass unavailable; used primary quote validation.")

    return mode, claims, excluded, warnings


@app.get("/health")
def health() -> dict[str, str]:
    """Health check endpoint."""
    return {"status": "ok"}


@app.get("/version")
def version() -> dict[str, Any]:
    """Return deployed build revision and safe provider status (never secrets)."""
    status = get_llm_status()
    shares = _is_shares_enabled()
    return {
        "git_sha": os.getenv("RENDER_GIT_COMMIT", "local").strip() or "local",
        "provider": status["provider"],
        "model": status["model"],
        "llm_configured": status["llm_configured"],
        "breaker_open": status["breaker_open"],
        "daily_calls_used": status["daily_calls_used"],
        "daily_quota_limit": status["daily_quota_limit"],
        "last_error": status["last_error"],
        "last_error_at": status["last_error_at"],
        "shares": shares,
        "shares_enabled": shares,
        "accounts_enabled": _is_accounts_enabled(),
    }


@app.get("/examples")
def examples() -> list[dict[str, str]]:
    """Return 3 sample client requests."""
    return EXAMPLES


@app.post("/analyze", response_model=AnalyzeResponse)
@limiter.limit("20/minute")
def analyze(
    request: Request,
    payload: AnalyzeRequest,
    x_eval_token: Optional[str] = Header(default=None, alias="X-Eval-Token"),
) -> AnalyzeResponse | JSONResponse:
    """Analyze a client request (and optional replies) into an evidence-backed brief."""
    clean_text = _strip_control_chars(payload.request_text)
    if not clean_text.strip():
        return JSONResponse(status_code=422, content={"error": "request_text must contain printable text."})

    clean_replies = [_strip_control_chars(r) for r in (payload.replies or []) if _strip_control_chars(r).strip()]
    clar_claims, clar_excluded = parse_clarification_claims(clean_text)

    # Pre-extraction deterministic input-intent gate (Feature 2).
    # Non-project inputs (arithmetic, greetings, jokes/poems, unrelated essays, nonsense)
    # return a friendly response without calling LLMs, caching, or fabricating a brief.
    is_followup = bool(
        clean_replies
        or payload.previous is not None
        or clar_claims
        or clar_excluded
    )
    intent = classify_input_intent(clean_text, is_followup=is_followup)
    if not intent.accepted:
        msg = intent.assistant_message or "Please describe a project or client requirements."
        return AnalyzeResponse(
            mode="rules_only",
            request_type="other",
            completeness=Completeness(stated=0, total=0),
            claims=[],
            excluded=[],
            missing=[],
            vague_terms=[],
            questions=[],
            brief=Brief(
                title="No project brief created",
                fields=[],
                checklist=[],
                exclusions=[],
                needs_clarification=[],
            ),
            changes=[],
            warnings=[msg],
            dependency_graph=None,
            critical_path=[],
            risks=[],
            readiness=None,
            intent=intent.model_dump(),
            requirement_coverage=[],
        )

    verify_flag = is_verify_enabled()

    cache_key = ResponseCache.make_key(clean_text, clean_replies, payload.previous, verify_flag)
    cache_enabled = _is_response_cache_enabled()
    if cache_enabled:
        cached = response_cache.get(cache_key)
        if cached is not None:
            return cached

    # Singleflight deduplication under concurrent multi-user load without post-request retention when cache is off
    with response_cache.singleflight(cache_key) as is_leader:
        if cache_enabled:
            cached_after_wait = response_cache.get(cache_key)
            if cached_after_wait is not None:
                return cached_after_wait
        elif not is_leader:
            inflight_shared = response_cache.get_inflight_result(cache_key)
            if inflight_shared is not None:
                return inflight_shared

        base_text, orig_indices = strip_clarification_lines_with_map(clean_text)

        if base_text.strip():
            mode, base_claims, base_excluded, warnings = _extract_and_validate(
                base_text, eval_token=x_eval_token
            )
            base_claims = remap_claims_to_clean_text(base_claims, clean_text, orig_indices)
            base_excluded = remap_claims_to_clean_text(base_excluded, clean_text, orig_indices)
        else:
            mode = "llm"
            base_claims = []
            base_excluded = []
            warnings = []

        vague_terms = scan_vague_terms(clean_text)
        claims, excluded, vague_terms, clar_changes = merge_clarifications(
            base_claims, base_excluded, clar_claims, clar_excluded, vague_terms
        )
        claims, intra_changes = detect_intra_request_conflicts(claims, excluded, clean_text)
        request_type = detect_request_type(clean_text, claims)
        missing = find_missing_topics(request_type, claims, excluded)
        completeness = compute_completeness(request_type, claims)
        brief = build_brief(request_type, claims, excluded)

        changes: list[Change] = list(clar_changes) + list(intra_changes)
        if clean_replies:
            reply_combined = "\n".join(clean_replies)
            _r_mode, reply_claims, reply_excluded, reply_warnings = _extract_and_validate(
                reply_combined, eval_token=x_eval_token
            )
            baseline: dict[str, Any] = payload.previous if payload.previous is not None else {
                "claims": [c.model_dump() for c in claims],
                "excluded": [e.model_dump() for e in excluded],
                "missing": [m.model_dump() for m in missing],
            }
            if _r_mode == "rules_only" and mode != "rules_only":
                warnings.extend(reply_warnings)
            changes.extend(detect_changes(baseline, reply_claims, reply_excluded))

        coverage = compute_requirement_coverage(
            request_type, claims, excluded, missing, changes
        )
        dependency_graph = build_dependency_graph(request_type, claims, excluded, missing)
        questions = build_questions(
            claims, missing, graph=dependency_graph, coverage=coverage, intent=intent
        )
        critical_path, _cp_meta = build_critical_path(dependency_graph, [q.topic for q in questions])
        risks = evaluate_risks(request_type, claims, excluded, missing, dependency_graph)

        readiness_summary = compute_readiness(
            claims=claims,
            excluded=excluded,
            missing=missing,
            questions=questions,
            changes=changes,
            requirement_coverage=coverage,
        )

        response = AnalyzeResponse(
            mode=mode,
            request_type=request_type,
            completeness=completeness,
            claims=claims,
            excluded=excluded,
            missing=missing,
            vague_terms=vague_terms,
            questions=questions,
            brief=brief,
            changes=changes,
            warnings=warnings,
            dependency_graph=dependency_graph.model_dump(by_alias=True),
            critical_path=[cp.model_dump() for cp in critical_path],
            risks=[rk.model_dump() for rk in risks],
            readiness=readiness_summary.model_dump(),
            intent=intent.model_dump(),
            requirement_coverage=[c.model_dump() for c in coverage],
        )

        response_cache.set_inflight_result(cache_key, response)
        if cache_enabled:
            response_cache.set(cache_key, response)
        return response


@app.post("/intake/validate-intent", response_model=InputIntentResult)
@limiter.limit("60/minute")
def validate_intent(request: Request, payload: IntentValidateRequest) -> InputIntentResult:
    """Statelessly classify input intent before requirement extraction (never retains input)."""
    clean = _strip_control_chars(payload.request_text)
    return classify_input_intent(clean, is_followup=payload.has_existing_project)


@app.post("/readiness", response_model=ReadinessSummary)
@limiter.limit("30/minute")
def readiness_check(request: Request, payload: ReadinessRequest) -> ReadinessSummary:
    """Derive canonical readiness checklist & blockers without invented numeric confidence scores."""
    return compute_readiness(
        claims=payload.claims,
        excluded=payload.excluded,
        missing=payload.missing,
        questions=payload.questions,
        changes=payload.changes,
        snapshot_status=payload.snapshot_status,
        blocking_keys=payload.blocking_keys,
        requirements=payload.requirements,
        requirement_coverage=payload.requirement_coverage,
        allow_override=payload.allow_override,
    )


@app.post("/impact", response_model=ImpactResponse)
@limiter.limit("20/minute")
def impact_preview(request: Request, payload: ImpactRequest) -> ImpactResponse:
    """Compute downstream scope impact for a single changed requirement."""
    affects, summary = compute_change_impact(payload.requirements, payload.change)
    return ImpactResponse(affects=[a.model_dump() for a in affects], summary=summary)


@app.post("/impact/sandbox", response_model=ImpactSandboxResponse)
@limiter.limit("30/minute")
def impact_sandbox(request: Request, payload: ImpactSandboxRequest) -> ImpactSandboxResponse:
    """Hypothetical non-mutating dependency & blocker preview (never confirms or alters baseline)."""
    return preview_impact_sandbox(payload)


@app.post("/history/diff", response_model=HistoryDiffResponse)
@limiter.limit("20/minute")
async def history_diff(request: Request, payload: HistoryDiffRequest) -> HistoryDiffResponse | JSONResponse:
    """Compare before and after snapshots with full evidence and removal/conflict detection."""
    body = await request.body()
    if len(body) > MAX_SHARE_PAYLOAD_BYTES:
        return JSONResponse(status_code=413, content={"error": "Snapshot payload exceeds 200 KB limit."})
    return diff_snapshots(payload.before, payload.after)


@app.post("/history/apply", response_model=HistoryApplyResponse)
@limiter.limit("20/minute")
async def history_apply(request: Request, payload: HistoryApplyRequest) -> HistoryApplyResponse | JSONResponse:
    """Apply conflict resolutions and rebuild snapshot brief deterministically."""
    body = await request.body()
    if len(body) > MAX_SHARE_PAYLOAD_BYTES:
        return JSONResponse(status_code=413, content={"error": "Snapshot payload exceeds 200 KB limit."})
    return apply_resolutions(payload.after, payload.resolutions, payload.before)


@app.post("/history/change-packet", response_model=ChangePacketResponse)
@limiter.limit("20/minute")
async def history_change_packet(request: Request, payload: ChangePacketRequest) -> ChangePacketResponse | JSONResponse:
    """Generate source-backed v1->v2 scope-change packet (costs/time stay 'not estimated' until entered)."""
    body = await request.body()
    if len(body) > MAX_SHARE_PAYLOAD_BYTES:
        return JSONResponse(status_code=413, content={"error": "Snapshot payload exceeds 200 KB limit."})
    return build_change_packet(payload)


@app.post("/history/receipt", response_model=HistoryReceiptResponse)
@limiter.limit("20/minute")
async def history_receipt(request: Request, payload: HistoryReceiptRequest) -> HistoryReceiptResponse | JSONResponse:
    """Generate selected-version decision audit receipt without verified-identity claims."""
    body = await request.body()
    if len(body) > MAX_SHARE_PAYLOAD_BYTES:
        return JSONResponse(status_code=413, content={"error": "Snapshot payload exceeds 200 KB limit."})
    return build_decision_receipts(
        payload.after,
        payload.before,
        resolutions=payload.resolutions,
        ledger_events=payload.ledger_events,
    )


@app.post("/intake/parse", response_model=IntakeParseResponse)
@limiter.limit("30/minute")
def intake_parse(request: Request, payload: IntakeParseRequest) -> IntakeParseResponse:
    """Statelessly parse pasted chat or plain-text transcripts into numbered turns."""
    return parse_chat_intake(payload)


@app.post("/intake/document", response_model=DocumentExtractResponse)
@limiter.limit("20/minute")
async def intake_document(
    request: Request,
    file: UploadFile = File(...),
) -> DocumentExtractResponse | JSONResponse:
    """Statelessly extract text + provenance from PDF, DOCX, TXT, Markdown, or CSV (never retained)."""
    try:
        chunks: list[bytes] = []
        total = 0
        while True:
            chunk = await file.read(64 * 1024)
            if not chunk:
                break
            total += len(chunk)
            if total > MAX_UPLOAD_BYTES:
                return JSONResponse(
                    status_code=413,
                    content={
                        "error": "file_too_large",
                        "message": f"File exceeds the {MAX_UPLOAD_BYTES // (1024 * 1024)} MB upload limit.",
                    },
                )
            chunks.append(chunk)
        content = b"".join(chunks)
        return extract_document(file.filename, content)
    except DocumentExtractionError as exc:
        return JSONResponse(
            status_code=exc.status_code,
            content={"error": exc.code, "message": exc.message},
        )
    finally:
        await file.close()


@app.post("/shares")
@limiter.limit("10/hour")
def shares_create(request: Request, payload: ShareCreateRequest) -> JSONResponse:
    """Create a redacted, expirable, revocable share link for a brief snapshot."""
    _require_shares_enabled()
    try:
        result = create_share(payload)
        return JSONResponse(status_code=200, content=result)
    except ValueError as exc:
        return JSONResponse(status_code=413, content={"error": str(exc)})


@app.post("/shares/lookup")
@limiter.limit("60/minute")
def shares_lookup(request: Request, payload: ShareLookupRequest) -> list[dict[str, Any]]:
    """Return status metadata for shares owned by caller's manage tokens."""
    _require_shares_enabled()
    return lookup_shares(payload.manage_tokens)


@app.get("/shares/{token}")
@limiter.limit("60/minute")
def shares_get(request: Request, token: str) -> dict[str, Any]:
    """Fetch filtered snapshot by public share token (404 unknown, 410 expired or revoked)."""
    _require_shares_enabled()
    try:
        data = fetch_share_by_token(token)
    except LookupError:
        raise HTTPException(
            status_code=410,
            detail="This shared brief is unavailable (expired or revoked).",
        )
    if data is None:
        raise HTTPException(status_code=404, detail="Shared brief not found.")
    return data


@app.post("/shares/{token}/review")
@limiter.limit("20/hour")
def shares_review(request: Request, token: str, payload: ShareReviewRequest) -> dict[str, Any]:
    """Submit plain-text client approval or requested changes on a shared brief."""
    _require_shares_enabled()
    try:
        result = submit_share_review(token, payload)
    except LookupError:
        raise HTTPException(
            status_code=410,
            detail="This shared brief is unavailable (expired or revoked).",
        )
    except PermissionError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    if result is None:
        raise HTTPException(status_code=404, detail="Shared brief not found.")
    return result


@app.post("/shares/{share_id}/revoke")
@limiter.limit("60/minute")
def shares_revoke(
    request: Request,
    share_id: str,
    x_manage_token: str = Header(default="", alias="X-Manage-Token"),
) -> dict[str, Any]:
    """Revoke a share immediately and delete its stored snapshot payload."""
    _require_shares_enabled()
    try:
        return revoke_share(share_id, x_manage_token)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.post("/shares/{share_id}/extend")
@limiter.limit("60/minute")
def shares_extend(
    request: Request,
    share_id: str,
    payload: ShareExtendRequest,
    x_manage_token: str = Header(default="", alias="X-Manage-Token"),
) -> dict[str, Any]:
    """Extend the expiry window of an active share."""
    _require_shares_enabled()
    try:
        return extend_share(share_id, x_manage_token, payload.expires_in)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except LookupError as exc:
        raise HTTPException(status_code=410, detail=str(exc))


@app.post("/shares/{share_id}/supersede")
@limiter.limit("60/minute")
def shares_supersede(
    request: Request,
    share_id: str,
    payload: ShareSupersedeRequest,
    x_manage_token: str = Header(default="", alias="X-Manage-Token"),
) -> dict[str, Any]:
    """Mark an older share as superseded by a newer token."""
    _require_shares_enabled()
    try:
        return supersede_share(share_id, x_manage_token, payload.new_token)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.post("/auth/signup", response_model=AuthResponse)
def auth_signup(payload: SignupRequest) -> AuthResponse | JSONResponse:
    """Create a user account with strong password validation (6+ chars, upper, lower, digit, special)."""
    _require_accounts_enabled()
    try:
        return create_user(payload)
    except ValueError as exc:
        return JSONResponse(status_code=400, content={"error": str(exc)})


@app.post("/auth/login", response_model=AuthResponse)
def auth_login(payload: LoginRequest) -> AuthResponse | JSONResponse:
    """Authenticate an existing user and issue a bearer token."""
    _require_accounts_enabled()
    result = authenticate_user(payload)
    if result is None:
        return JSONResponse(status_code=401, content={"error": "Invalid email or password."})
    return result


@app.post("/auth/logout")
def auth_logout(authorization: Optional[str] = Header(default=None)) -> dict[str, str]:
    """Revoke the current bearer token."""
    _require_accounts_enabled()
    token = _extract_bearer_token(authorization)
    if token:
        revoke_token(token)
    return {"status": "logged_out"}


@app.get("/auth/me", response_model=UserProfile)
def auth_me(current_user: UserProfile = Depends(get_current_user)) -> UserProfile:
    """Return the signed-in user's profile."""
    return current_user


@app.patch("/auth/me", response_model=UserProfile)
def auth_update_me(
    payload: ProfileUpdateRequest,
    current_user: UserProfile = Depends(get_current_user),
) -> UserProfile | JSONResponse:
    """Update user profile details or password."""
    try:
        return update_user_profile(current_user.id, payload)
    except ValueError as exc:
        return JSONResponse(status_code=400, content={"error": str(exc)})


@app.delete("/auth/me")
def auth_delete_me(
    authorization: Optional[str] = Header(default=None),
    current_user: UserProfile = Depends(get_current_user),
) -> dict[str, str]:
    """Delete the signed-in user account and all associated saved chats."""
    token = _extract_bearer_token(authorization)
    delete_user_account(current_user.id)
    if token:
        revoke_token(token)
    return {"status": "deleted"}


@app.get("/chats", response_model=list[ChatRecord])
def chats_list(current_user: UserProfile = Depends(get_current_user)) -> list[ChatRecord]:
    """List saved brief/analysis sessions for the signed-in user."""
    return list_user_chats(current_user.id)


@app.post("/chats", response_model=ChatRecord)
def chats_create(
    payload: ChatCreateRequest,
    current_user: UserProfile = Depends(get_current_user),
) -> ChatRecord:
    """Save a new analysis/brief session to the signed-in user's history."""
    return create_user_chat(current_user.id, payload)


@app.patch("/chats/{chat_id}", response_model=ChatRecord)
def chats_update(
    chat_id: int,
    payload: ChatUpdateRequest,
    current_user: UserProfile = Depends(get_current_user),
) -> ChatRecord | JSONResponse:
    """Update a saved brief/analysis session."""
    updated = update_user_chat(current_user.id, chat_id, payload)
    if updated is None:
        return JSONResponse(status_code=404, content={"error": "Chat session not found."})
    return updated


@app.delete("/chats/{chat_id}", response_model=None)
def chats_delete(
    chat_id: int,
    current_user: UserProfile = Depends(get_current_user),
) -> dict[str, str]:
    """Delete a saved brief/analysis session."""
    deleted = delete_user_chat(current_user.id, chat_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Chat session not found.")
    return {"status": "deleted"}

