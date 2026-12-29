"""Multi-provider OpenAI-compatible LLM client with failover, circuit breaker, and daily quota guard."""

import hmac
import json
import logging
import os
import re
import threading
import time
from datetime import datetime, timezone
from typing import Any, Optional

import httpx
from dotenv import load_dotenv
from openai import OpenAI

from app.models import Claim
from app.prompts import VERIFY_SYSTEM_PROMPT, build_verify_prompt

load_dotenv()

_LOGGER = logging.getLogger("briefready.llm")
_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)
_CLIENT_LOCK = threading.Lock()
_CACHED_CLIENTS: dict[tuple[str, str], OpenAI] = {}

_BREAKER_THRESHOLD = 3
_BREAKER_COOLDOWN_SECONDS = 60.0
_PER_PROVIDER_TIMEOUT = 12.0
_TOTAL_BUDGET_SECONDS = 25.0

_PROVIDER_DEFAULTS: dict[str, tuple[str, str]] = {
    "groq": ("https://api.groq.com/openai/v1", "openai/gpt-oss-120b"),
    "gemini": ("https://generativelanguage.googleapis.com/v1beta/openai/", "gemini-2.5-flash"),
    "ollama": ("http://localhost:11434/v1", "qwen2.5:3b"),
}

_STATE_LOCK = threading.Lock()
_FAILURE_COUNTS: dict[str, int] = {}
_OPEN_UNTIL: dict[str, float] = {}
_QUOTA_DAY: str = ""
_DAILY_LLM_CALLS: int = 0
_LAST_ERROR_SUMMARY: Optional[str] = None
_LAST_ERROR_AT: Optional[str] = None


class LLMUnavailable(Exception):
    """Raised when configured LLM providers are missing, open-breaker, over quota, or fail."""


def reset_llm_runtime_state() -> None:
    """Reset circuit breakers and daily quota counter (for tests)."""
    global _QUOTA_DAY, _DAILY_LLM_CALLS, _LAST_ERROR_SUMMARY, _LAST_ERROR_AT
    with _STATE_LOCK:
        _FAILURE_COUNTS.clear()
        _OPEN_UNTIL.clear()
        _QUOTA_DAY = ""
        _DAILY_LLM_CALLS = 0
        _LAST_ERROR_SUMMARY = None
        _LAST_ERROR_AT = None


def _strip_markdown_fences(raw: str) -> str:
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = _FENCE_RE.sub("", cleaned).strip()
    if not cleaned.startswith("{"):
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end > start:
            cleaned = cleaned[start : end + 1].strip()
    return cleaned


def _clean_env_value(raw: str) -> str:
    """Strip whitespace and accidental surrounding single/double quotes from env vars."""
    val = raw.strip()
    if len(val) >= 2 and ((val[0] == '"' and val[-1] == '"') or (val[0] == "'" and val[-1] == "'")):
        val = val[1:-1].strip()
    return val


def _configured_providers() -> list[tuple[str, str, str, str]]:
    """Return ordered [(provider, base_url, api_key, model)] from env."""
    raw_list = _clean_env_value(os.getenv("LLM_PROVIDERS", ""))
    primary_provider = _clean_env_value(os.getenv("LLM_PROVIDER", "groq")).lower() or "groq"
    names = [p.strip().lower() for p in raw_list.split(",") if p.strip()] if raw_list else [primary_provider]

    specs: list[tuple[str, str, str, str]] = []
    seen: set[str] = set()
    for name in names:
        if name in seen:
            continue
        seen.add(name)
        prefix = f"LLM_{name.upper()}_"
        is_primary = len(specs) == 0 and name == primary_provider

        base_url = _clean_env_value(os.getenv(f"{prefix}BASE_URL", ""))
        if not base_url and (is_primary or not raw_list):
            base_url = _clean_env_value(os.getenv("LLM_BASE_URL", ""))
        if not base_url:
            base_url = _PROVIDER_DEFAULTS.get(name, ("", ""))[0]

        api_key = _clean_env_value(os.getenv(f"{prefix}API_KEY", ""))
        if not api_key and (is_primary or not raw_list):
            api_key = _clean_env_value(os.getenv("LLM_API_KEY", ""))

        model = _clean_env_value(os.getenv(f"{prefix}MODEL", ""))
        if not model and (is_primary or not raw_list):
            model = _clean_env_value(os.getenv("LLM_MODEL", ""))
        if not model:
            model = _PROVIDER_DEFAULTS.get(name, ("", ""))[1]

        specs.append((name, base_url, api_key, model))
    return specs


def _get_daily_quota_limit() -> int:
    raw = os.getenv("DAILY_LLM_QUOTA", "500").strip()
    try:
        return max(0, int(raw))
    except ValueError:
        return 500


def _consume_daily_quota(eval_token: Optional[str] = None) -> None:
    """Enforce global daily LLM quota unless valid X-Eval-Token is presented."""
    global _QUOTA_DAY, _DAILY_LLM_CALLS
    expected_eval = os.getenv("EVAL_ACCESS_TOKEN", "").strip()
    if expected_eval and eval_token and hmac.compare_digest(eval_token, expected_eval):
        return

    limit = _get_daily_quota_limit()
    if limit <= 0:
        return
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    with _STATE_LOCK:
        if _QUOTA_DAY != today:
            _QUOTA_DAY = today
            _DAILY_LLM_CALLS = 0
        if _DAILY_LLM_CALLS >= limit:
            _LOGGER.warning("Daily global LLM quota reached (%d calls).", limit)
            raise LLMUnavailable("Daily LLM quota exhausted.")
        _DAILY_LLM_CALLS += 1


def is_verify_enabled() -> bool:
    """Return True when the optional verification pass flag VERIFY=true is active."""
    return os.getenv("VERIFY", "false").strip().lower() in ("1", "true", "yes", "on")


def get_llm_status() -> dict[str, Any]:
    """Return safe LLM configuration and non-secret health metadata for /version."""
    specs = _configured_providers()
    active = [
        (prov, mod)
        for prov, base, key, mod in specs
        if base and mod and (prov == "ollama" or bool(key))
    ]
    provider = active[0][0] if active else (specs[0][0] if specs else "groq")
    model = active[0][1] if active else (specs[0][3] if specs else "")
    configured = bool(active)
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    now = time.monotonic()
    with _STATE_LOCK:
        daily_used = _DAILY_LLM_CALLS if _QUOTA_DAY == today else 0
        breaker_open = _OPEN_UNTIL.get(provider, 0.0) > now
        last_error = _LAST_ERROR_SUMMARY
        last_error_at = _LAST_ERROR_AT
    return {
        "provider": provider,
        "model": model,
        "llm_configured": configured,
        "breaker_open": breaker_open,
        "daily_calls_used": daily_used,
        "daily_quota_limit": _get_daily_quota_limit(),
        "last_error": last_error,
        "last_error_at": last_error_at,
    }


def _get_shared_client(base_url: str, api_key: str) -> OpenAI:
    """Reuse pooled HTTP/TLS connections per (base_url, api_key) pair."""
    cache_key = (base_url, api_key)
    with _CLIENT_LOCK:
        existing = _CACHED_CLIENTS.get(cache_key)
        if existing is not None:
            return existing
        http_client = httpx.Client(
            timeout=httpx.Timeout(_PER_PROVIDER_TIMEOUT, connect=5.0),
            limits=httpx.Limits(max_connections=40, max_keepalive_connections=16),
        )
        client = OpenAI(
            base_url=base_url,
            api_key=api_key,
            timeout=_PER_PROVIDER_TIMEOUT,
            max_retries=0,
            http_client=http_client,
        )
        _CACHED_CLIENTS[cache_key] = client
        return client


def _is_breaker_open(provider: str) -> bool:
    now = time.monotonic()
    with _STATE_LOCK:
        until = _OPEN_UNTIL.get(provider, 0.0)
        if until > now:
            return True
        if until > 0.0:
            _OPEN_UNTIL.pop(provider, None)
        return False


def _safe_error_summary(provider: str, model: str, exc: Exception) -> str:
    """Format a key-safe failure summary for logs and /version diagnostics."""
    status_code = getattr(exc, "status_code", None)
    status_note = f" HTTP {status_code}" if status_code is not None else ""
    return f"{provider}/{model}: {type(exc).__name__}{status_note}"


def _record_success(provider: str) -> None:
    global _LAST_ERROR_SUMMARY, _LAST_ERROR_AT
    with _STATE_LOCK:
        _FAILURE_COUNTS[provider] = 0
        _OPEN_UNTIL.pop(provider, None)
        _LAST_ERROR_SUMMARY = None
        _LAST_ERROR_AT = None


def _record_failure(provider: str, exc: Optional[Exception] = None, model: str = "") -> None:
    global _LAST_ERROR_SUMMARY, _LAST_ERROR_AT
    with _STATE_LOCK:
        if exc is not None:
            _LAST_ERROR_SUMMARY = _safe_error_summary(provider, model or "unknown", exc)
            _LAST_ERROR_AT = datetime.now(timezone.utc).isoformat()
        count = _FAILURE_COUNTS.get(provider, 0) + 1
        _FAILURE_COUNTS[provider] = count
        if count >= _BREAKER_THRESHOLD:
            _OPEN_UNTIL[provider] = time.monotonic() + _BREAKER_COOLDOWN_SECONDS
            _LOGGER.warning("Circuit breaker opened for provider=%s for %.0fs", provider, _BREAKER_COOLDOWN_SECONDS)


def _invoke_single_provider(
    client: Any,
    provider: str,
    model: str,
    system_prompt: str,
    user_prompt: str,
    max_tokens: int,
    deadline: float,
) -> dict[str, Any]:
    use_json_mode = True
    last_error: Optional[Exception] = None

    for attempt in range(2):
        remaining = deadline - time.monotonic()
        if remaining <= 0.2:
            raise TimeoutError("Total failover latency budget exhausted.")
        call_timeout = min(_PER_PROVIDER_TIMEOUT, remaining)
        try:
            kwargs: dict[str, Any] = {
                "model": model,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                "temperature": 0,
                "max_tokens": max_tokens,
                "timeout": call_timeout,
            }
            if use_json_mode:
                kwargs["response_format"] = {"type": "json_object"}

            response = client.chat.completions.create(**kwargs)
            content = (response.choices[0].message.content or "").strip()
            cleaned = _strip_markdown_fences(content)
            parsed = json.loads(cleaned)
            if not isinstance(parsed, dict):
                raise ValueError("LLM response JSON root must be an object.")
            return parsed
        except Exception as exc:  # noqa: BLE001
            last_error = exc
            status_code = getattr(exc, "status_code", None)
            _LOGGER.warning(
                "LLM call failed provider=%s model=%s attempt=%d error=%s status=%s",
                provider,
                model,
                attempt + 1,
                type(exc).__name__,
                status_code,
            )
            err_lower = str(exc).lower()
            if attempt == 0 and (
                isinstance(exc, json.JSONDecodeError)
                or "response_format" in err_lower
                or "json_validate_failed" in err_lower
                or "failed to generate json" in err_lower
                or status_code == 400
            ):
                if "response_format" in err_lower or "json" in err_lower or status_code == 400:
                    use_json_mode = False
                continue
            break

    assert last_error is not None
    raise last_error


def call_json_with_meta(
    system_prompt: str,
    user_prompt: str,
    *,
    max_tokens: int = 1100,
    clients: Optional[dict[str, Any]] = None,
    eval_token: Optional[str] = None,
) -> tuple[dict[str, Any], Optional[str]]:
    """Call configured providers in failover order with circuit breaker and total budget.

    Returns (parsed_json, failover_provider_name_if_fallback_used).
    """
    specs = _configured_providers()
    usable: list[tuple[str, Any, str]] = []
    for prov, base_url, api_key, model in specs:
        if clients is not None and prov in clients:
            usable.append((prov, clients[prov], model or "mock-model"))
            continue
        if not base_url or not model or (prov != "ollama" and not api_key):
            continue
        usable.append((prov, _get_shared_client(base_url, api_key or "ollama"), model))

    if not usable:
        raise LLMUnavailable("No LLM provider configured.")

    if clients is None:
        _consume_daily_quota(eval_token=eval_token)

    deadline = time.monotonic() + _TOTAL_BUDGET_SECONDS
    last_error: Optional[Exception] = None

    for idx, (prov, cli, mod) in enumerate(usable):
        if _is_breaker_open(prov):
            _LOGGER.warning("Skipping provider=%s (circuit breaker open).", prov)
            continue
        if time.monotonic() >= deadline:
            break
        try:
            parsed = _invoke_single_provider(cli, prov, mod, system_prompt, user_prompt, max_tokens, deadline)
            _record_success(prov)
            fallback_used = prov if idx > 0 else None
            return parsed, fallback_used
        except Exception as exc:  # noqa: BLE001
            last_error = exc
            status_code = getattr(exc, "status_code", None)
            default_model = _PROVIDER_DEFAULTS.get(prov, ("", ""))[1]
            # If live Groq hits quota/rate-limit/model error on a custom or deprecated model (e.g. llama-3.3-70b-versatile),
            # fall back once to Groq's default active model before tripping the breaker.
            if (
                clients is None
                and prov == "groq"
                and default_model
                and mod != default_model
                and status_code in (400, 404, 429)
                and (deadline - time.monotonic()) > 1.5
            ):
                _LOGGER.warning(
                    "Groq model fallback: %s -> %s after HTTP %s",
                    mod,
                    default_model,
                    status_code,
                )
                try:
                    parsed = _invoke_single_provider(
                        cli, prov, default_model, system_prompt, user_prompt, max_tokens, deadline
                    )
                    _record_success(prov)
                    return parsed, None
                except Exception as fallback_exc:  # noqa: BLE001
                    last_error = fallback_exc
                    _record_failure(prov, fallback_exc, default_model)
                    continue
            _record_failure(prov, exc, mod)

    if last_error is None:
        raise LLMUnavailable("All LLM providers are skipped or over budget.")
    status_code = getattr(last_error, "status_code", None)
    status_note = f", HTTP {status_code}" if status_code is not None else ""
    raise LLMUnavailable(f"LLM call failed across providers ({type(last_error).__name__}{status_note}).")


def call_json(
    system_prompt: str,
    user_prompt: str,
    *,
    max_tokens: int = 1100,
    client: Optional[Any] = None,
) -> dict[str, Any]:
    """Backwards-compatible single-dict wrapper around call_json_with_meta."""
    if client is not None:
        specs = _configured_providers()
        prov = specs[0][0] if specs else "mock"
        mod = specs[0][3] if specs else "mock-model"
        return _invoke_single_provider(
            client, prov, mod, system_prompt, user_prompt, max_tokens, time.monotonic() + _TOTAL_BUDGET_SECONDS
        )
    parsed, _fallback = call_json_with_meta(system_prompt, user_prompt, max_tokens=max_tokens)
    return parsed


def verify_confirmed_claims(
    original_text: str,
    confirmed_claims: list[Claim],
    *,
    client: Optional[Any] = None,
) -> dict[str, bool]:
    """Run one batched verification pass on confirmed claims."""
    if not confirmed_claims:
        return {}
    prompt = build_verify_prompt(original_text, confirmed_claims)
    parsed = call_json(VERIFY_SYSTEM_PROMPT, prompt, max_tokens=500, client=client)
    results = parsed.get("results", [])
    verdict: dict[str, bool] = {}
    if isinstance(results, list):
        for row in results:
            if isinstance(row, dict) and isinstance(row.get("id"), str):
                verdict[row["id"]] = bool(row.get("supported", True))
    return verdict
