"""Health and readiness router."""

from __future__ import annotations

import os

from fastapi import APIRouter

from app.schemas import Envelope, Health, Tier

router = APIRouter(tags=["system"])


@router.get("/health", response_model=Envelope[Health])
def health():
    tiers_up: list[Tier] = []
    if os.environ.get("GROQ_API_KEY"):
        tiers_up.append(Tier.groq)
    if os.environ.get("GEMINI_API_KEY"):
        tiers_up.append(Tier.gemini)
    # Local tier / cache always available
    tiers_up.append(Tier.local)
    tiers_up.append(Tier.cache)

    status = "ok" if tiers_up else "degraded"
    return Envelope(
        success=True,
        data=Health(status=status, tiers_up=tiers_up),
        error=None,
    )
