"""Pytest fixtures for Pakka Order backend.

Provides `fake_llm` fixture patching `_provider_call` seam in `app.services.llm`
and an isolated TestClient.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app, limiter
from app.services import cache, llm


class FakeLLM:
    """Returns canned dicts per role; can simulate timeouts and validation errors."""

    def __init__(self):
        self.responses: dict[str, list] = {}  # role -> queue of dicts or Exceptions
        self.calls: list[tuple[str, str]] = []  # (role, tier)

    def queue(self, role: str, *items):
        self.responses.setdefault(role, []).extend(items)

    async def call(self, role: str, tier: str, prompt: str = "", **kwargs):
        self.calls.append((role, tier))
        if role not in self.responses or not self.responses[role]:
            # Default response
            return {"reasons": ["Default fake reason 1", "Default fake reason 2"]}
        item = self.responses[role].pop(0)
        if isinstance(item, Exception):
            raise item
        return item


@pytest.fixture(autouse=True)
def _reset_env_and_cache(monkeypatch):
    from app.db import DB, _in_memory_db

    monkeypatch.setattr(DB, "get_client", classmethod(lambda cls: None))
    _in_memory_db.reset_seed()
    cache.cache_clear()
    yield
    cache.cache_clear()


@pytest.fixture
def fake_llm(monkeypatch):
    fake = FakeLLM()
    monkeypatch.setattr(llm, "_provider_call", fake.call)
    return fake


@pytest.fixture
def client():
    limiter.reset()
    with TestClient(app) as c:
        yield c
    limiter.reset()
