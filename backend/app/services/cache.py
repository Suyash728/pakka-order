"""TTL cache for LLM results."""

from __future__ import annotations

import hashlib
import threading
import time
from collections import OrderedDict

_CACHE_MAX = 512
_cache: OrderedDict[str, tuple[float, dict]] = OrderedDict()
_cache_lock = threading.Lock()


def cache_key(role: str, model: str, normalized_input: str) -> str:
    blob = f"{role}:{model}:{normalized_input}"
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()


def cache_get(key: str) -> dict | None:
    with _cache_lock:
        hit = _cache.get(key)
        if hit is None:
            return None
        expires, result = hit
        if expires < time.monotonic():
            del _cache[key]
            return None
        _cache.move_to_end(key)
        return dict(result)


def cache_put(key: str, result: dict, ttl: float = 86400.0) -> None:
    with _cache_lock:
        _cache[key] = (time.monotonic() + ttl, dict(result))
        _cache.move_to_end(key)
        while len(_cache) > _CACHE_MAX:
            _cache.popitem(last=False)


def cache_clear() -> None:
    with _cache_lock:
        _cache.clear()
