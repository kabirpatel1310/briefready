"""Provider-agnostic OpenAI-compatible LLM client with connection pooling and retry."""

import json
import logging
import os
import re
import threading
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
_CACHED_CLIENT: Optional[tuple[str, str, OpenAI]] = None


class LLMUnavailable(Exception):
    """Raised when the configured LLM provider is missing, unreachable, or returns invalid JSON."""


def _strip_markdown_fences(raw: str) -> str:
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = _FENCE_RE.sub("", cleaned).strip()
    return cleaned


def _get_settings() -> tuple[str, str, str, str, bool]:
    provider = os.getenv("LLM_PROVIDER", "groq").strip().lower()
    base_url = os.getenv("LLM_BASE_URL", "").strip()
    api_key = os.getenv("LLM_API_KEY", "").strip()
    model = os.getenv("LLM_MODEL", "").strip()
    verify = os.getenv("VERIFY", "false").strip().lower() in ("1", "true", "yes", "on")

    if not base_url:
        if provider == "groq":
            base_url = "https://api.groq.com/openai/v1"
        elif provider == "gemini":
            base_url = "https://generativelanguage.googleapis.com/v1beta/openai/"
        elif provider == "ollama":
            base_url = "http://localhost:11434/v1"

    if not model:
        if provider == "groq":
            model = "llama-3.3-70b-versatile"
        elif provider == "gemini":
            model = "gemini-2.5-flash"
        elif provider == "ollama":
            model = "qwen2.5:3b"

    return provider, base_url, api_key, model, verify


def is_verify_enabled() -> bool:
    """Return True when the optional verification pass flag VERIFY=true is active."""
    return os.getenv("VERIFY", "false").strip().lower() in ("1", "true", "yes", "on")


def _get_shared_client(base_url: str, api_key: str) -> OpenAI:
    """Reuse pooled HTTP/TLS connections across requests for lower latency under load."""
    global _CACHED_CLIENT
    with _CLIENT_LOCK:
        if _CACHED_CLIENT is not None and _CACHED_CLIENT[0] == base_url and _CACHED_CLIENT[1] == api_key:
            return _CACHED_CLIENT[2]
        http_client = httpx.Client(
            timeout=httpx.Timeout(18.0, connect=5.0),
            limits=httpx.Limits(max_connections=40, max_keepalive_connections=16),
        )
        client = OpenAI(
            base_url=base_url,
            api_key=api_key,
            timeout=18.0,
            max_retries=0,
            http_client=http_client,
        )
        _CACHED_CLIENT = (base_url, api_key, client)
        return client


def call_json(
    system_prompt: str,
    user_prompt: str,
    *,
    max_tokens: int = 1100,
    client: Optional[Any] = None,
) -> dict[str, Any]:
    """Call the configured OpenAI-compatible chat completion endpoint and parse JSON.

    Retries once on invalid JSON or transient exception, then raises LLMUnavailable.
    Never logs prompt text, user input, or API keys.
    """
    provider, base_url, api_key, model, _ = _get_settings()
    if client is None:
        if provider != "ollama" and not api_key:
            raise LLMUnavailable("LLM API key not configured.")
        if not base_url or not model:
            raise LLMUnavailable("LLM base URL or model not configured.")
        client = _get_shared_client(base_url, api_key or "ollama")

    last_error: Optional[Exception] = None
    use_json_mode = True

    for attempt in range(2):
        try:
            kwargs: dict[str, Any] = {
                "model": model,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                "temperature": 0,
                "max_tokens": max_tokens,
                "timeout": 18.0,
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
            # Log only safe metadata (never prompt/request text or API keys) for Render diagnostics.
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
                "response_format" in err_lower
                or "json_validate_failed" in err_lower
                or "failed to generate json" in err_lower
                or status_code == 400
            ):
                use_json_mode = False

    status_code = getattr(last_error, "status_code", None)
    status_note = f", HTTP {status_code}" if status_code is not None else ""
    raise LLMUnavailable(
        f"LLM call failed after retry ({type(last_error).__name__}{status_note})."
    )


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
