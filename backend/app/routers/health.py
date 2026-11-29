"""Health and readiness router."""

from __future__ import annotations

import os
import time

import httpx
from fastapi import APIRouter

from app.schemas import Envelope, Health, Tier

router = APIRouter(tags=["system"])

# The local tier is a vLLM server on the presenter's desktop. Probe it instead of assuming it,
# and cache the answer briefly so /health stays fast.
_LOCAL_PROBE_TTL_S = 30.0
_local_probe: dict[str, float | bool] = {"at": 0.0, "up": False}


async def _local_tier_up() -> bool:
    now = time.monotonic()
    if now - float(_local_probe["at"]) < _LOCAL_PROBE_TTL_S:
        return bool(_local_probe["up"])
    base = os.environ.get("VLLM_BASE_URL", "http://localhost:8000/v1").rstrip("/")
    up = False
    try:
        async with httpx.AsyncClient(timeout=0.5) as client:
            res = await client.get(f"{base}/models")
            up = res.status_code == 200
    except httpx.HTTPError:
        up = False
    _local_probe.update(at=now, up=up)
    return up


@router.get("/health", response_model=Envelope[Health])
async def health():
    tiers_up: list[Tier] = []
    if os.environ.get("GROQ_API_KEY"):
        tiers_up.append(Tier.groq)
    if os.environ.get("GEMINI_API_KEY"):
        tiers_up.append(Tier.gemini)
    if await _local_tier_up():
        tiers_up.append(Tier.local)
    # Cached verdicts for the seeded sample cases are always available.
    tiers_up.append(Tier.cache)

    live = [t for t in tiers_up if t != Tier.cache]
    status = "ok" if live else "degraded"
    return Envelope(
        success=True,
        data=Health(status=status, tiers_up=tiers_up),
        error=None,
    )
