"""Thread-safe in-memory SHA-256 LRU+TTL cache with singleflight request deduplication."""

import hashlib
import json
import threading
import time
from collections import OrderedDict
from contextlib import contextmanager
from typing import Any, Iterator, Optional

from app.models import AnalyzeResponse


class ResponseCache:
    """Thread-safe LRU + TTL cache keyed by SHA-256 of request inputs."""

    def __init__(
        self,
        max_size: int = 512,
        llm_ttl_seconds: int = 3600,
        rules_ttl_seconds: int = 60,
    ) -> None:
        self._max_size = max_size
        self._llm_ttl = llm_ttl_seconds
        self._rules_ttl = rules_ttl_seconds
        self._lock = threading.RLock()
        self._store: OrderedDict[str, tuple[float, dict[str, Any]]] = OrderedDict()
        self._inflight: dict[str, threading.Event] = {}

    @staticmethod
    def make_key(
        request_text: str,
        replies: Optional[list[str]],
        previous: Optional[dict[str, Any]],
        verify: bool,
    ) -> str:
        payload = json.dumps(
            {
                "request_text": request_text,
                "replies": replies or [],
                "previous": previous,
                "verify": verify,
            },
            sort_keys=True,
            ensure_ascii=False,
        )
        return hashlib.sha256(payload.encode("utf-8")).hexdigest()

    def get(self, key: str) -> Optional[AnalyzeResponse]:
        now = time.monotonic()
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                return None
            expires_at, raw = entry
            if now > expires_at:
                del self._store[key]
                return None
            self._store.move_to_end(key)
            return AnalyzeResponse.model_validate(raw)

    def set(self, key: str, response: AnalyzeResponse) -> None:
        ttl = self._llm_ttl if response.mode == "llm" else self._rules_ttl
        expires_at = time.monotonic() + ttl
        dumped = response.model_dump()
        with self._lock:
            self._store[key] = (expires_at, dumped)
            self._store.move_to_end(key)
            while len(self._store) > self._max_size:
                self._store.popitem(last=False)

    @contextmanager
    def singleflight(self, key: str) -> Iterator[bool]:
        """Coordinate concurrent identical requests so only one hits the LLM.

        Yields True if this caller is the leader, False if it waited for another leader.
        """
        event: Optional[threading.Event] = None
        is_leader = False
        with self._lock:
            if key in self._inflight:
                event = self._inflight[key]
            else:
                event = threading.Event()
                self._inflight[key] = event
                is_leader = True

        if not is_leader:
            event.wait(timeout=22.0)
            yield False
            return

        try:
            yield True
        finally:
            with self._lock:
                self._inflight.pop(key, None)
                event.set()

    def clear(self) -> None:
        with self._lock:
            self._store.clear()
            self._inflight.clear()
