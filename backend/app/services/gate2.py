"""Gate 2 Proof-of-Item audit and decision engine."""

from __future__ import annotations

import json
from pathlib import Path

from pydantic import BaseModel, Field

from app.db import DB
from app.schemas import (
    OrderState,
    ReturnDecision,
    ReturnDecisionType,
    TagMatch,
    Tier,
    Verdict,
)
from app.services import challenge as challenge_service
from app.services import freshness as freshness_service
from app.services import ledger, llm, trace

_CACHED_VERDICTS_FILE = Path(__file__).resolve().parents[3] / "seed" / "cached_verdicts.json"
_CACHED_VERDICTS: dict = {}
if _CACHED_VERDICTS_FILE.exists():
    try:
        _CACHED_VERDICTS = json.loads(_CACHED_VERDICTS_FILE.read_text())
    except Exception:
        _CACHED_VERDICTS = {}


class VisionOutputSchema(BaseModel):
    tag_match: TagMatch
    tag_text_read: str | None = None
    gesture_ok: bool
    wear_signs: list[str] = Field(default_factory=list, max_length=6)
    confidence: float = Field(ge=0.0, le=1.0)


def evaluate_decision_rules(verdict: Verdict) -> tuple[ReturnDecisionType, list[str]]:
    """Deterministic 5-rule decision tree from agents/graph.md:

    1. tag_match in {MISMATCH, MISSING} -> BLOCK_AND_ESCALATE
    2. gesture_ok == False and challenge unexpired -> BLOCK_AND_ESCALATE
    3. tag_match == UNREADABLE or confidence < 0.6 -> HOLD_FOR_SELLER
    4. wear_signs non-empty and tag_match == MATCH -> HOLD_FOR_SELLER
    5. else -> APPROVE_REVERSE_PICKUP
    """
    reasons: list[str] = []

    # Rule 1
    if verdict.tag_match in (TagMatch.MISSING, TagMatch.MISMATCH):
        reasons.append(f"Tag check failed: status is {verdict.tag_match.value}")
        if verdict.tag_match == TagMatch.MISSING:
            reasons.append("Original brand tag was not found attached to garment.")
        else:
            reasons.append("Visible tag number does not match dispatched invoice tag.")
        return ReturnDecisionType.BLOCK_AND_ESCALATE, reasons

    # Rule 2
    if not verdict.gesture_ok:
        reasons.append("Proof-of-Item challenge gesture not verified in uploaded photo.")
        return ReturnDecisionType.BLOCK_AND_ESCALATE, reasons

    # Rule 3
    if verdict.tag_match == TagMatch.UNREADABLE:
        reasons.append("Tag is present but unreadable due to angle or blur.")
        return ReturnDecisionType.HOLD_FOR_SELLER, reasons
    if verdict.confidence < 0.6:
        reasons.append(
            f"Model audit confidence ({verdict.confidence:.2f}) below safe threshold (0.60)."
        )
        return ReturnDecisionType.HOLD_FOR_SELLER, reasons

    # Rule 4
    if verdict.wear_signs and verdict.tag_match == TagMatch.MATCH:
        signs_text = ", ".join(verdict.wear_signs)
        reasons.append(f"Matching tag verified, but wear signs detected: {signs_text}")
        return ReturnDecisionType.HOLD_FOR_SELLER, reasons

    # Rule 5
    reasons.append("All checks passed: genuine tag attached, gesture verified, no wear signs.")
    return ReturnDecisionType.APPROVE_REVERSE_PICKUP, reasons


async def verify_return_evidence(
    order_id: str,
    nonce: str,
    whole_bytes: bytes,
    tag_bytes: bytes,
) -> ReturnDecision:
    order = DB.get_order(order_id)
    if not order:
        raise ValueError("ORDER_NOT_FOUND")

    # Validate challenge nonce
    challenge_service.validate_challenge(nonce, order_id)
    challenge_service.mark_challenge_used(nonce)

    # Run R6 Freshness audit (soft signal)
    freshness = freshness_service.check_freshness(tag_bytes)
    expected_tag_id = order.get("invoice_tag_id", "")

    # Vision prompt inputs
    prompt = (
        "System: Audit a return for a clothing item. Report ONLY visible features.\n"
        f"Expected tag ID: {expected_tag_id} Gesture: TWO_FINGERS Target: BRAND_TAG\n"
        "Image 1 = whole item. Image 2 = close-up. Image 3 = catalog reference.\n"
        "Return JSON only:\n"
        '{"tag_match": "MATCH" | "MISMATCH" | "MISSING" | "UNREADABLE", '
        '"tag_text_read": string or null, "gesture_ok": true | false, '
        '"wear_signs": [up to 6 short phrases], "confidence": number 0..1}'
    )

    is_cached = False
    tier_used = Tier.local

    try:
        vision_res, tier_used, _ms = await llm.call_llm(
            role="vision",
            prompt=prompt,
            response_model=VisionOutputSchema,
            order_id=order_id,
            node="vision_audit",
        )
        verdict = Verdict(
            tag_match=vision_res.tag_match,
            tag_text_read=vision_res.tag_text_read,
            gesture_ok=vision_res.gesture_ok,
            wear_signs=vision_res.wear_signs,
            confidence=vision_res.confidence,
            freshness=freshness,
        )
    except Exception:
        # Fall back to seeded cached verdict if available
        if order_id in _CACHED_VERDICTS:
            c = _CACHED_VERDICTS[order_id]
            verdict = Verdict(
                tag_match=TagMatch(c["tag_match"]),
                tag_text_read=c.get("tag_text_read"),
                gesture_ok=bool(c["gesture_ok"]),
                wear_signs=list(c.get("wear_signs", [])),
                confidence=float(c["confidence"]),
                freshness=freshness,
            )
            is_cached = True
            tier_used = Tier.cache
            trace.emit(
                order_id=order_id,
                node="vision_audit",
                status="cached",
                tier=Tier.cache,
                summary=f"vision_audit fallback: served cached verdict for {order_id}",
            )
        else:
            verdict = Verdict(
                tag_match=TagMatch.UNREADABLE,
                gesture_ok=False,
                wear_signs=[],
                confidence=0.5,
                freshness=freshness,
            )

    decision, reasons = evaluate_decision_rules(verdict)

    # State update and ledger
    saved_inr = 0
    if decision == ReturnDecisionType.BLOCK_AND_ESCALATE:
        new_state = OrderState.RETURN_BLOCKED
        if ledger.record_return_saved(order_id, 120):
            saved_inr = 120
    elif decision == ReturnDecisionType.HOLD_FOR_SELLER:
        new_state = OrderState.RETURN_HOLD
    else:
        new_state = OrderState.RETURN_APPROVED

    DB.update_order_state(order_id, new_state)

    summary_text = (
        f"Gate 2 · {verdict.tag_match.value} · gesture {verdict.gesture_ok} → {decision.value}"
    )[:160]
    trace.emit(
        order_id=order_id,
        node="decide",
        status="cached" if is_cached else "ok",
        tier=tier_used,
        summary=summary_text,
    )

    return ReturnDecision(
        order_id=order_id,
        verdict=verdict,
        decision=decision,
        reasons=reasons,
        saved_inr=saved_inr,
        tier_used=tier_used,
        cached=is_cached,
    )
