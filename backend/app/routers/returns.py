"""Returns router for challenge issuance and evidence submission."""

from __future__ import annotations

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile

from app.ratelimit import limiter, model_route_limit
from app.schemas import (
    Challenge,
    Envelope,
    ReturnDecision,
    ReturnRequest,
)
from app.services import challenge as challenge_service
from app.services import gate2

router = APIRouter(prefix="/api/returns", tags=["returns"])

ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_FILE_BYTES = 5 * 1024 * 1024  # 5 MB


@router.post("/{order_id}/challenge", response_model=Envelope[Challenge])
def issue_challenge(order_id: str, payload: ReturnRequest):
    """Gate 2 — return request issues a fresh live challenge (R4)."""
    try:
        challenge = challenge_service.generate_challenge(order_id)
        return Envelope(success=True, data=challenge, error=None)
    except ValueError as exc:
        msg = str(exc)
        if msg == "ORDER_NOT_FOUND":
            raise HTTPException(status_code=404, detail="Order not found") from exc
        elif msg == "INVALID_STATE":
            raise HTTPException(
                status_code=409, detail="Action not allowed in current state"
            ) from exc
        raise HTTPException(status_code=422, detail=msg) from exc


@router.post("/{order_id}/evidence", response_model=Envelope[ReturnDecision])
@limiter.limit(model_route_limit)
async def submit_evidence(
    request: Request,
    order_id: str,
    nonce: str = Form(min_length=8, max_length=64),
    whole: UploadFile = File(...),  # noqa: B008
    tag: UploadFile = File(...),  # noqa: B008
):
    """Gate 2 - upload 2 photos, get verdict + decision (R5-R8)."""
    # 1. Type validation
    if whole.content_type not in ALLOWED_TYPES or tag.content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=415, detail="Unsupported image format. Allowed: jpg, png, webp"
        )

    # 2. Read bytes and check size
    whole_bytes = await whole.read()
    tag_bytes = await tag.read()

    if len(whole_bytes) > MAX_FILE_BYTES or len(tag_bytes) > MAX_FILE_BYTES:
        raise HTTPException(status_code=413, detail="File size exceeds 5 MB limit")

    try:
        decision = await gate2.verify_return_evidence(
            order_id=order_id,
            nonce=nonce,
            whole_bytes=whole_bytes,
            tag_bytes=tag_bytes,
        )
        return Envelope(success=True, data=decision, error=None)
    except ValueError as exc:
        msg = str(exc)
        if msg == "ORDER_NOT_FOUND":
            raise HTTPException(status_code=404, detail="Order not found") from exc
        elif msg == "CHALLENGE_EXPIRED":
            raise HTTPException(
                status_code=410, detail="Challenge expired or nonce mismatch"
            ) from exc
        elif msg == "INVALID_STATE":
            raise HTTPException(
                status_code=409, detail="Action not allowed in current state"
            ) from exc
        raise HTTPException(status_code=422, detail=msg) from exc
