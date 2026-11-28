"""Orders router for listing orders and trace events."""

from __future__ import annotations

from fastapi import APIRouter, Query

from app.db import DB
from app.schemas import (
    ApiError,
    ApiErrorCode,
    Envelope,
    Order,
    OrderPage,
    OrderState,
    TraceEvent,
)
from app.services import trace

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
