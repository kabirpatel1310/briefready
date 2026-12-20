"""In-memory SHA-256 LRU response cache. Never logs or persists user text."""

import hashlib
import json
from collections import OrderedDict
from typing import Any, Optional

from app.models import AnalyzeResponse


class ResponseCache:
    """Thread-safe-enough small LRU cache keyed by SHA-256 of request inputs."""

    def __init__(self, max_size: int = 128) -> None:
        self._max_size = max_size
        self._store: OrderedDict[str, dict[str, Any]] = OrderedDict()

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
        raw = self._store.get(key)
        if raw is None:
            return None
        self._store.move_to_end(key)
        return AnalyzeResponse.model_validate(raw)

    def set(self, key: str, response: AnalyzeResponse) -> None:
        self._store[key] = response.model_dump()
        self._store.move_to_end(key)
        while len(self._store) > self._max_size:
            self._store.popitem(last=False)

    def clear(self) -> None:
        self._store.clear()
