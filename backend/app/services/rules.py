"""Deterministic rules engine for Gate 1 (COD Shield).

Pure functions implementing the signal weight table in agents/graph.md. No I/O.
"""

from __future__ import annotations

import json
import re
from datetime import datetime
from pathlib import Path
from typing import Any

from app.schemas import RiskBand, Signal, SignalCode

_PINCODE_FILE = Path(__file__).resolve().parents[3] / "seed" / "pincode_rto.json"
_PINCODE_BANDS: dict[str, str] = {}
if _PINCODE_FILE.exists():
    try:
        _PINCODE_BANDS = json.loads(_PINCODE_FILE.read_text())
    except Exception:
        _PINCODE_BANDS = {}


def check_phone_pattern(phone_masked: str) -> bool:
    digits = re.sub(r"\D", "", phone_masked)
    if re.search(r"(\d)\1{3,}", digits):
        return True
    for i in range(len(digits) - 3):
        slice4 = digits[i : i + 4]
        if slice4 in "0123456789" or slice4 in "9876543210":
            return True
    return False


def is_address_vague(address: str) -> bool:
    addr = address.strip().lower()
    if len(addr) < 25:
        return True
    pattern = r"\b(flat|room|house|plot|bldg|building|h\.no|f-?\d+|\d+[/,-]\d+)\b"
    has_house_num = bool(re.search(pattern, addr))
    has_digits = bool(re.search(r"\d+", addr))
    prefixes = ("near ", "opp ", "behind ")
    if any(addr.startswith(p) for p in prefixes) and not (has_house_num or has_digits):
        return True
    return not (has_house_num or has_digits)


def calculate_signals(
    order: dict[str, Any], seller_aov: int = 1400
) -> tuple[list[Signal], int, RiskBand]:
    signals: list[Signal] = []

    pincode = str(order.get("pincode", ""))
    band = _PINCODE_BANDS.get(pincode, "LOW")
    if band == "HIGH":
        signals.append(
            Signal(
                code=SignalCode.PINCODE_RTO_HIGH,
                label="High RTO pincode history",
                weight=30,
            )
        )
    elif band == "MEDIUM":
        signals.append(
            Signal(
                code=SignalCode.PINCODE_RTO_MEDIUM,
                label="Moderate RTO pincode history",
                weight=15,
            )
        )

    address = str(order.get("address", ""))
    if is_address_vague(address):
        signals.append(
            Signal(
                code=SignalCode.ADDRESS_VAGUE,
                label="Vague or landmark-only address",
                weight=20,
            )
        )

    order_val = int(order.get("value_inr", 0))
    if order_val > 2 * seller_aov:
        signals.append(
            Signal(
                code=SignalCode.VALUE_ANOMALY,
                label=f"Order value (₹{order_val}) > 2x seller AOV (₹{seller_aov})",
                weight=15,
            )
        )

    placed_at_str = str(order.get("placed_at", ""))
    if placed_at_str:
        try:
            dt = datetime.fromisoformat(placed_at_str.replace("Z", "+00:00"))
            if 0 <= dt.hour < 5:
                signals.append(
                    Signal(
                        code=SignalCode.LATE_NIGHT,
                        label="Placed between 00:00 and 05:00 IST",
                        weight=10,
                    )
                )
        except Exception:
            pass

    if order.get("first_time_buyer", True) and order.get("payment") == "COD":
        signals.append(
            Signal(
                code=SignalCode.FIRST_TIME_COD,
                label="First-time buyer with COD payment",
                weight=10,
            )
        )

    buyer_masked = str(order.get("buyer_masked", ""))
    if check_phone_pattern(buyer_masked):
        signals.append(
            Signal(
                code=SignalCode.PHONE_PATTERN,
                label="Repetitive or sequential phone pattern",
                weight=15,
            )
        )

    score = min(100, sum(s.weight for s in signals))

    if score >= 60:
        risk_band = RiskBand.HIGH
    elif score >= 35:
        risk_band = RiskBand.MEDIUM
    else:
        risk_band = RiskBand.LOW

    return signals, score, risk_band
