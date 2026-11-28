"""Trace service emitting structured audit events into the database and realtime bus."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from app.db import DB
from app.schemas import Tier, TraceEvent, TraceStatus


def emit(
    order_id: str,
    node: str,
    status: TraceStatus | str,
    tier: Tier | str | None = None,
    model: str | None = None,
    tool: str | None = None,
    ms: int = 0,
    summary: str = "",
) -> TraceEvent:
    """Emit an event for an order and persist to database."""
    clean_summary = (summary or f"{node} completed")[:160]
    now = datetime.now(UTC)

    status_enum = TraceStatus(status) if isinstance(status, str) else status
    if isinstance(tier, str) and tier in Tier._value2member_map_:
        tier_enum: Tier | None = Tier(tier)
    elif isinstance(tier, Tier):
        tier_enum = tier
    else:
        tier_enum = None

    ev_dict: dict[str, Any] = {
        "order_id": order_id,
        "node": node,
        "tool": tool,
        "tier": tier_enum.value if tier_enum else None,
        "model": model,
        "status": status_enum.value,
        "ms": ms,
        "summary": clean_summary,
        "created_at": now.isoformat(),
    }

    DB.add_event(ev_dict)

    return TraceEvent(
        order_id=order_id,
        node=node,
        tool=tool,
        tier=tier_enum,
        model=model,
        status=status_enum,
        ms=ms,
        summary=clean_summary,
        created_at=now,
    )


def list_events(order_id: str) -> list[TraceEvent]:
    raw_events = DB.list_events(order_id)
    result: list[TraceEvent] = []
    for r in raw_events:
        created = r["created_at"]
        if isinstance(created, str):
            dt = datetime.fromisoformat(created.replace("Z", "+00:00"))
        else:
            dt = created

        t = r.get("tier")
        tier_val = Tier(t) if t in Tier._value2member_map_ else None

        result.append(
            TraceEvent(
                order_id=r["order_id"],
                node=r["node"],
                tool=r.get("tool"),
                tier=tier_val,
                model=r.get("model"),
                status=TraceStatus(r["status"]),
                ms=r.get("ms", 0),
                summary=r.get("summary", ""),
                created_at=dt,
            )
        )
    return result
