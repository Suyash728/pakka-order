"""R12: FastMCP server exposing Pakka Order tools to other AI agents.

Tools:
- score_cod_order(order_id: str) -> RiskResult
- verify_return(order_id: str) -> dict (latest return audit or decision)
"""

from __future__ import annotations

from mcp.server.fastmcp import FastMCP

from app.db import DB
from app.schemas import RiskResult
from app.services import gate1

mcp = FastMCP("pakka-order-agent")


@mcp.tool()
async def score_cod_order(order_id: str) -> dict:
    """Score a COD order using deterministic signals and plain-English reasons."""
    res: RiskResult = await gate1.score_cod_order(order_id)
    return res.model_dump()


@mcp.tool()
def verify_return(order_id: str) -> dict:
    """Read latest return verification and audit decision for an order."""
    order = DB.get_order(order_id)
    if not order:
        return {"error": "Order not found", "order_id": order_id}

    events = DB.list_events(order_id)
    return_events = [e for e in events if "Gate 2" in str(e.get("summary", ""))]
    latest = return_events[-1] if return_events else None

    return {
        "order_id": order_id,
        "state": order.get("state"),
        "latest_audit": latest,
    }
