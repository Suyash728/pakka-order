"""Brief and ledger routes."""

from __future__ import annotations

from fastapi import APIRouter

from app.db import DB
from app.schemas import Brief, BriefTotals, Envelope, Ledger
from app.services import ledger as ledger_service

router = APIRouter(prefix="/api", tags=["seller"])


@router.get("/brief", response_model=Envelope[Brief])
def get_brief():
    """Hinglish seller brief + totals (R9)."""
    ledger_data = ledger_service.get_ledger()
    orders_all, _ = DB.list_orders(limit=100)

    cod_converted = sum(1 for o in orders_all if o.get("state") == "CONVERTED_PREPAID")
    cod_cancelled = sum(1 for o in orders_all if o.get("state") == "AUTO_CANCEL")
    returns_blocked = sum(1 for o in orders_all if o.get("state") == "RETURN_BLOCKED")
    returns_approved = sum(1 for o in orders_all if o.get("state") == "RETURN_APPROVED")
    holds = sum(1 for o in orders_all if o.get("state") in ("HOLD_FOR_REVIEW", "RETURN_HOLD"))

    text_hinglish = (
        f"Aaj Pakka Order ne kul ₹{ledger_data.total_inr} margin bachaya! "
        f"{cod_converted} COD converted, {returns_blocked} returns blocked. "
        f"Abhi {holds} orders review ke liye ruka hua hai."
    )

    return Envelope(
        success=True,
        data=Brief(
            text_hinglish=text_hinglish,
            totals=BriefTotals(
                saved_inr=ledger_data.total_inr,
                cod_converted=cod_converted,
                cod_cancelled=cod_cancelled,
                returns_blocked=returns_blocked,
                returns_approved=returns_approved,
                holds=holds,
            ),
        ),
        error=None,
    )


@router.get("/ledger", response_model=Envelope[Ledger])
def get_ledger():
    ledger_data = ledger_service.get_ledger()
    return Envelope(
        success=True,
        data=ledger_data,
        error=None,
    )
