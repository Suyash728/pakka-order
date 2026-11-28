"""Demo setup router for loading seeded cases idempotently."""

from __future__ import annotations

from fastapi import APIRouter

from app.db import DB
from app.schemas import DemoLoadRequest, DemoLoadResult, Envelope

router = APIRouter(prefix="/api/demo", tags=["demo"])


@router.post("/load", response_model=Envelope[DemoLoadResult])
def load_demo(payload: DemoLoadRequest):
    order_ids, focus_order_id = DB.reset_and_load(payload.case.value)
    return Envelope(
        success=True,
        data=DemoLoadResult(
            order_ids=order_ids,
            focus_order_id=focus_order_id,
        ),
        error=None,
    )
