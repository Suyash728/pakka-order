import io

import pytest
from PIL import Image

from app import mcp_server
from app.schemas import FreshnessFlag
from app.services import freshness


def test_freshness_check_flags_low_resolution():
    # Create small 100x100 image in memory
    img = Image.new("RGB", (100, 100), color="red")
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    res = freshness.check_freshness(buf.getvalue())
    assert FreshnessFlag.LOW_RESOLUTION in res.flags


def test_stripped_exif_flags_not_blocks():
    # 800x800 image without EXIF metadata
    img = Image.new("RGB", (800, 800), color="blue")
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    res = freshness.check_freshness(buf.getvalue())
    assert res.exif_present is False
    assert FreshnessFlag.NO_EXIF in res.flags


@pytest.mark.asyncio
async def test_mcp_tools(client, fake_llm):
    client.post("/api/demo/load", json={"case": "cod_high_risk"})
    fake_llm.queue(
        "explain",
        {"reasons": ["Risk reason 1", "Risk reason 2"]},
    )
    # Test score_cod_order MCP tool
    scored = await mcp_server.score_cod_order("PO-0101")
    assert scored["order_id"] == "PO-0101"
    assert scored["score"] >= 60

    # Test verify_return MCP tool
    ret = mcp_server.verify_return("PO-0101")
    assert ret["order_id"] == "PO-0101"
