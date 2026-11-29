"""Shared rate limiter (AGENTS.md: 30/min/IP on /score and /evidence).

Lives in its own module so routers can decorate endpoints without importing app.main.
Override with RATE_LIMIT (e.g. "1000/minute" for e2e).
"""

from __future__ import annotations

import os

from slowapi import Limiter
from slowapi.util import get_remote_address

# key_style="endpoint": one bucket per route per IP, not one per order URL.
limiter = Limiter(key_func=get_remote_address, key_style="endpoint")


def model_route_limit() -> str:
    return os.environ.get("RATE_LIMIT", "30/minute")
