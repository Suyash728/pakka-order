"""Brief and ledger routes."""

from __future__ import annotations

from fastapi import APIRouter

from app.schemas import Envelope, Ledger
from app.services import ledger as ledger_service

router = APIRouter(prefix="/api", tags=["seller"])


@router.get("/ledger", response_model=Envelope[Ledger])
def get_ledger():
    ledger_data = ledger_service.get_ledger()
    return Envelope(
        success=True,
        data=ledger_data,
        error=None,
    )
