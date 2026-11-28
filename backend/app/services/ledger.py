"""Ledger service tracking INR margin protected."""

from __future__ import annotations

from app.db import DB
from app.schemas import Ledger, LedgerByGate


def get_ledger() -> Ledger:
    data = DB.get_ledger()
    return Ledger(
        total_inr=data["total_inr"],
        by_gate=LedgerByGate(
            cod=data["by_gate"]["cod"],
            returns=data["by_gate"]["returns"],
        ),
    )


def record_cod_saved(order_id: str, saved_inr: int = 200) -> bool:
    return DB.record_ledger(order_id=order_id, gate="COD", saved_inr=saved_inr)


def record_return_saved(order_id: str, saved_inr: int = 120) -> bool:
    return DB.record_ledger(order_id=order_id, gate="RETURN", saved_inr=saved_inr)
