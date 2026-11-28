"""Pydantic schemas mirroring openapi.yaml for Pakka Order API."""

from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")


class ApiErrorCode(StrEnum):
    VALIDATION_ERROR = "VALIDATION_ERROR"
    ORDER_NOT_FOUND = "ORDER_NOT_FOUND"
    INVALID_STATE = "INVALID_STATE"
    CHALLENGE_EXPIRED = "CHALLENGE_EXPIRED"
    FILE_TOO_LARGE = "FILE_TOO_LARGE"
    UNSUPPORTED_TYPE = "UNSUPPORTED_TYPE"
    RATE_LIMITED = "RATE_LIMITED"
    MODELS_UNAVAILABLE = "MODELS_UNAVAILABLE"
    INTERNAL = "INTERNAL"


class ApiError(BaseModel):
    code: ApiErrorCode
    message: str


class Envelope[T](BaseModel):
    success: bool
    data: T | None = None
    error: ApiError | None = None


class Tier(StrEnum):
    groq = "groq"
    gemini = "gemini"
    local = "local"
    cache = "cache"


class Health(BaseModel):
    status: str = Field(description="ok or degraded")
    tiers_up: list[Tier]


class OrderState(StrEnum):
    NEW = "NEW"
    SHIP_VERIFIED = "SHIP_VERIFIED"
    CONVERTED_PREPAID = "CONVERTED_PREPAID"
    HOLD_FOR_REVIEW = "HOLD_FOR_REVIEW"
    AUTO_CANCEL = "AUTO_CANCEL"
    DELIVERED = "DELIVERED"
    RETURN_REQUESTED = "RETURN_REQUESTED"
    CHALLENGE_ISSUED = "CHALLENGE_ISSUED"
    RETURN_APPROVED = "RETURN_APPROVED"
    RETURN_BLOCKED = "RETURN_BLOCKED"
    RETURN_HOLD = "RETURN_HOLD"


class DemoLoadCase(StrEnum):
    day = "day"
    cod_high_risk = "cod_high_risk"
    return_wardrobing = "return_wardrobing"
    return_replay = "return_replay"
    return_genuine = "return_genuine"


class DemoLoadRequest(BaseModel):
    case: DemoLoadCase


class DemoLoadResult(BaseModel):
    order_ids: list[str]
    focus_order_id: str


class Order(BaseModel):
    id: str = Field(pattern=r"^PO-[0-9]{4}$")
    sku: str
    title: str
    value_inr: int = Field(ge=0)
    payment: str = Field(pattern=r"^(COD|PREPAID)$")
    buyer_masked: str
    address: str
    pincode: str = Field(pattern=r"^[1-9][0-9]{5}$")
    placed_at: datetime
    state: OrderState


class OrderPage(BaseModel):
    items: list[Order]
    next_cursor: str | None = None


class SignalCode(StrEnum):
    PINCODE_RTO_HIGH = "PINCODE_RTO_HIGH"
    PINCODE_RTO_MEDIUM = "PINCODE_RTO_MEDIUM"
    ADDRESS_VAGUE = "ADDRESS_VAGUE"
    VALUE_ANOMALY = "VALUE_ANOMALY"
    LATE_NIGHT = "LATE_NIGHT"
    FIRST_TIME_COD = "FIRST_TIME_COD"
    PHONE_PATTERN = "PHONE_PATTERN"


class Signal(BaseModel):
    code: SignalCode
    label: str
    weight: int


class RiskBand(StrEnum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"


class RiskResult(BaseModel):
    order_id: str
    band: RiskBand
    score: int = Field(ge=0, le=100)
    signals: list[Signal]
    reasons: list[str] = Field(max_length=4)
    state: OrderState
    tier_used: Tier
    ms: int


class Nudge(BaseModel):
    message_hinglish: str
    upi_link: str
    discount_inr: int = 25
    voice_url: str | None = None


class StateChange(BaseModel):
    order_id: str
    state: OrderState
    saved_inr: int = Field(ge=0)


class OverrideDecision(StrEnum):
    SHIP = "SHIP"
    CANCEL = "CANCEL"
    APPROVE_RETURN = "APPROVE_RETURN"
    BLOCK_RETURN = "BLOCK_RETURN"


class OverrideRequest(BaseModel):
    decision: OverrideDecision
    note: str | None = Field(default=None, max_length=200)


class ReturnReason(StrEnum):
    DEFECTIVE = "DEFECTIVE"
    WRONG_SIZE = "WRONG_SIZE"
    NOT_AS_DESCRIBED = "NOT_AS_DESCRIBED"
    CHANGED_MIND = "CHANGED_MIND"


class ReturnRequest(BaseModel):
    reason: ReturnReason
    buyer_note: str | None = Field(default=None, max_length=300)


class Challenge(BaseModel):
    nonce: str
    gesture: str
    target: str
    instruction_hinglish: str
    expires_at: datetime


class FreshnessFlag(StrEnum):
    NO_EXIF = "NO_EXIF"
    OLDER_THAN_CHALLENGE = "OLDER_THAN_CHALLENGE"
    SOFTWARE_EDITED = "SOFTWARE_EDITED"
    LOW_RESOLUTION = "LOW_RESOLUTION"


class Freshness(BaseModel):
    exif_present: bool
    captured_at: datetime | None = None
    flags: list[FreshnessFlag] = Field(default_factory=list)


class TagMatch(StrEnum):
    MATCH = "MATCH"
    MISMATCH = "MISMATCH"
    MISSING = "MISSING"
    UNREADABLE = "UNREADABLE"


class Verdict(BaseModel):
    tag_match: TagMatch
    tag_text_read: str | None = None
    gesture_ok: bool
    wear_signs: list[str] = Field(default_factory=list, max_length=6)
    confidence: float = Field(ge=0.0, le=1.0)
    freshness: Freshness | None = None


class ReturnDecisionType(StrEnum):
    APPROVE_REVERSE_PICKUP = "APPROVE_REVERSE_PICKUP"
    BLOCK_AND_ESCALATE = "BLOCK_AND_ESCALATE"
    HOLD_FOR_SELLER = "HOLD_FOR_SELLER"


class ReturnDecision(BaseModel):
    order_id: str
    verdict: Verdict
    decision: ReturnDecisionType
    reasons: list[str]
    saved_inr: int = Field(ge=0)
    tier_used: Tier
    cached: bool = False


class TraceStatus(StrEnum):
    ok = "ok"
    retry = "retry"
    fallback = "fallback"
    error = "error"
    cached = "cached"


class TraceEvent(BaseModel):
    order_id: str
    node: str
    tool: str | None = None
    tier: Tier | None = None
    model: str | None = None
    status: TraceStatus
    ms: int = 0
    summary: str = Field(max_length=160)
    created_at: datetime


class BriefTotals(BaseModel):
    saved_inr: int
    cod_converted: int
    cod_cancelled: int
    returns_blocked: int
    returns_approved: int
    holds: int


class Brief(BaseModel):
    text_hinglish: str
    voice_url: str | None = None
    totals: BriefTotals


class LedgerByGate(BaseModel):
    cod: int
    returns: int


class Ledger(BaseModel):
    total_inr: int
    by_gate: LedgerByGate
