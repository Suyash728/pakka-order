"""Live challenge generation service for Gate 2 (Proof-of-Item).

Random gesture x target from seed/challenges.json, secrets.token_urlsafe nonce,
expires in 10 minutes. Ensures no repeat of previous gesture for the same order.
"""

from __future__ import annotations

import contextlib
import json
import random
import secrets
from datetime import UTC, datetime, timedelta
from pathlib import Path

from app.db import DB, _in_memory_db
from app.schemas import Challenge, OrderState

_CHALLENGES_FILE = Path(__file__).resolve().parents[3] / "seed" / "challenges.json"
_CHALLENGES_CONFIG: dict = {}
if _CHALLENGES_FILE.exists():
    try:
        _CHALLENGES_CONFIG = json.loads(_CHALLENGES_FILE.read_text())
    except Exception:
        _CHALLENGES_CONFIG = {}


def generate_challenge(order_id: str) -> Challenge:
    order = DB.get_order(order_id)
    if not order:
        raise ValueError("ORDER_NOT_FOUND")

    current_state = order.get("state")
    if current_state not in (
        OrderState.DELIVERED.value,
        OrderState.RETURN_REQUESTED.value,
        OrderState.CHALLENGE_ISSUED.value,
    ):
        raise ValueError("INVALID_STATE")

    gestures = list(_CHALLENGES_CONFIG.get("gestures", {}).keys()) or [
        "TWO_FINGERS",
        "THUMBS_UP",
        "OPEN_PALM",
    ]
    targets = list(_CHALLENGES_CONFIG.get("targets", {}).keys()) or [
        "BRAND_TAG",
        "MRP_TAG",
        "SIZE_LABEL",
    ]
    gesture_labels = _CHALLENGES_CONFIG.get("gestures", {})
    target_labels = _CHALLENGES_CONFIG.get("targets", {})

    # Check previous challenge gesture for this order to prevent repeats
    prev_challenges = (
        [
            c
            for c in DB.get_client()
            .table("challenges")
            .select("*")
            .eq("order_id", order_id)
            .execute()
            .data
        ]
        if DB.get_client()
        else [c for c in _in_memory_db.challenges.values() if c.get("order_id") == order_id]
    )

    last_gesture = None
    if prev_challenges:
        last_gesture = prev_challenges[-1].get("gesture")

    available_gestures = [g for g in gestures if g != last_gesture] or gestures
    chosen_gesture = random.choice(available_gestures)
    chosen_target = random.choice(targets)

    nonce = secrets.token_urlsafe(16)
    expires_at = datetime.now(UTC) + timedelta(minutes=10)

    item_title = str(order.get("title", "Item")).split(",")[0]
    gesture_text = gesture_labels.get(chosen_gesture, chosen_gesture)
    target_text = target_labels.get(chosen_target, chosen_target)
    instruction = (
        f"{item_title} ka {target_text} {gesture_text} ke saath photo mein dikhaiye. "
        "10 min mein upload karein."
    )

    # Record in DB (Supabase when configured, in-memory otherwise)
    record = {
        "nonce": nonce,
        "order_id": order_id,
        "gesture": chosen_gesture,
        "target": chosen_target,
        "expires_at": expires_at.isoformat(),
        "created_at": datetime.now(UTC).isoformat(),
        "used": False,
    }
    with _in_memory_db.lock:
        _in_memory_db.challenges[nonce] = dict(record)
    client = DB.get_client()
    if client:
        with contextlib.suppress(Exception):
            client.table("challenges").insert(
                {
                    "nonce": nonce,
                    "order_id": order_id,
                    "gesture": chosen_gesture,
                    "target": chosen_target,
                    "expires_at": expires_at.isoformat(),
                    "used": False,
                }
            ).execute()

    # Update state to CHALLENGE_ISSUED
    DB.update_order_state(order_id, OrderState.CHALLENGE_ISSUED)

    return Challenge(
        nonce=nonce,
        gesture=chosen_gesture,
        target=chosen_target,
        instruction_hinglish=instruction,
        expires_at=expires_at,
    )


def validate_challenge(nonce: str, order_id: str) -> dict:
    """Validate nonce and expiry. Returns challenge dict or raises."""
    client = DB.get_client()
    challenge = None
    if client:
        try:
            res = client.table("challenges").select("*").eq("nonce", nonce).maybe_single().execute()
            if res.data:
                challenge = res.data
        except Exception:
            pass

    if challenge is None:
        with _in_memory_db.lock:
            mem = _in_memory_db.challenges.get(nonce)
            challenge = dict(mem) if mem else None

    # Check expiry
    now = datetime.now(UTC)
    if challenge:
        if challenge.get("order_id") != order_id:
            raise ValueError("CHALLENGE_EXPIRED")
        if challenge.get("used"):
            raise ValueError("CHALLENGE_EXPIRED")
        exp_str = challenge.get("expires_at", "")
        exp_dt = datetime.fromisoformat(exp_str.replace("Z", "+00:00"))
        if exp_dt < now:
            raise ValueError("CHALLENGE_EXPIRED")
        return challenge

    # Unknown nonce: never accept a challenge we did not issue.
    raise ValueError("CHALLENGE_EXPIRED")


def mark_challenge_used(nonce: str) -> None:
    with _in_memory_db.lock:
        if nonce in _in_memory_db.challenges:
            _in_memory_db.challenges[nonce]["used"] = True
    client = DB.get_client()
    if client:
        with contextlib.suppress(Exception):
            client.table("challenges").update({"used": True}).eq("nonce", nonce).execute()
