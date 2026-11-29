"""Orders router for listing orders, scoring COD orders, nudges, mock pay, and overrides."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query, Request

from app.db import DB
from app.ratelimit import limiter, model_route_limit
from app.schemas import (
    ApiError,
    ApiErrorCode,
    Envelope,
    Nudge,
    Order,
    OrderPage,
    OrderState,
    OverrideRequest,
    RiskResult,
    StateChange,
    TraceEvent,
)
from app.services import gate1, trace

router = APIRouter(prefix="/api/orders", tags=["orders"])


@router.get("", response_model=Envelope[OrderPage])
def list_orders(
    state: OrderState | None = Query(default=None),  # noqa: B008
    limit: int = Query(default=20, ge=1, le=50),
    cursor: str | None = Query(default=None),
):
    items_raw, next_cursor = DB.list_orders(
        state=state.value if state else None,
        limit=limit,
        cursor=cursor,
    )
    orders = [Order.model_validate(item) for item in items_raw]
    return Envelope(
        success=True,
        data=OrderPage(items=orders, next_cursor=next_cursor),
        error=None,
    )


@router.post("/{order_id}/score", response_model=Envelope[RiskResult])
@limiter.limit(model_route_limit)
async def score_order(order_id: str, request: Request):
    """Gate 1 — score a COD order with plain-English reasons (R2)."""
    try:
        res = await gate1.score_cod_order(order_id)
        return Envelope(success=True, data=res, error=None)
    except ValueError as exc:
        msg = str(exc)
        if msg == "ORDER_NOT_FOUND":
            raise HTTPException(status_code=404, detail="Order not found") from exc
        elif msg == "INVALID_STATE":
            raise HTTPException(
                status_code=409, detail="Action not allowed in current state"
            ) from exc
        raise HTTPException(status_code=422, detail=msg) from exc


@router.post("/{order_id}/nudge", response_model=Envelope[Nudge])
async def nudge_order(order_id: str):
    """Gate 1 — Hinglish confirmation + prepaid offer (R3)."""
    try:
        res = await gate1.compose_nudge(order_id)
        return Envelope(success=True, data=res, error=None)
    except ValueError as exc:
        msg = str(exc)
        if msg == "ORDER_NOT_FOUND":
            raise HTTPException(status_code=404, detail="Order not found") from exc
        elif msg == "INVALID_STATE":
            raise HTTPException(
                status_code=409, detail="Action not allowed in current state"
            ) from exc
        raise HTTPException(status_code=422, detail=msg) from exc


@router.post("/{order_id}/pay", response_model=Envelope[StateChange])
def mock_pay(order_id: str):
    """Gate 1 — mock UPI payment converts COD to prepaid (R3)."""
    try:
        res = gate1.process_payment(order_id)
        return Envelope(success=True, data=res, error=None)
    except ValueError as exc:
        msg = str(exc)
        if msg == "ORDER_NOT_FOUND":
            raise HTTPException(status_code=404, detail="Order not found") from exc
        elif msg == "INVALID_STATE":
            raise HTTPException(
                status_code=409, detail="Action not allowed in current state"
            ) from exc
        raise HTTPException(status_code=422, detail=msg) from exc


@router.post("/{order_id}/override", response_model=Envelope[StateChange])
def override_order(order_id: str, payload: OverrideRequest):
    """Seller one-tap override (R9, human approval)."""
    try:
        res = gate1.apply_override(order_id, payload.decision, payload.note)
        return Envelope(success=True, data=res, error=None)
    except ValueError as exc:
        msg = str(exc)
        if msg == "ORDER_NOT_FOUND":
            raise HTTPException(status_code=404, detail="Order not found") from exc
        elif msg == "INVALID_STATE":
            raise HTTPException(
                status_code=409, detail="Action not allowed in current state"
            ) from exc
        raise HTTPException(status_code=422, detail=msg) from exc


@router.get("/{order_id}/events", response_model=Envelope[list[TraceEvent]])
def list_order_events(order_id: str):
    order = DB.get_order(order_id)
    if not order:
        return Envelope(
            success=False,
            data=None,
            error=ApiError(
                code=ApiErrorCode.ORDER_NOT_FOUND,
                message=f"Order {order_id} not found",
            ),
        )
    events = trace.list_events(order_id)
    return Envelope(
        success=True,
        data=events,
        error=None,
    )
