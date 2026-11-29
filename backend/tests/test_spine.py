import pytest
from pydantic import BaseModel

from app.schemas import ApiErrorCode, Tier
from app.services import llm, trace


class SampleExplainOutput(BaseModel):
    reasons: list[str]


def test_health(client):
    res = client.get("/health")
    assert res.status_code == 200
    data = res.json()
    assert data["success"] is True
    assert data["data"]["status"] in ("ok", "degraded")
    assert "cache" in data["data"]["tiers_up"]


def test_health_reports_local_only_when_vllm_answers(client, monkeypatch):
    from app.routers import health as health_mod

    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setenv("VLLM_BASE_URL", "http://127.0.0.1:9/v1")  # nothing listens on port 9
    health_mod._local_probe.update(at=0.0, up=False)
    data = client.get("/health").json()["data"]
    assert data["tiers_up"] == ["cache"]
    assert data["status"] == "degraded"

    health_mod._local_probe.update(at=__import__("time").monotonic(), up=True)
    assert "local" in client.get("/health").json()["data"]["tiers_up"]


def test_demo_load_idempotent(client):
    res1 = client.post("/api/demo/load", json={"case": "day"})
    assert res1.status_code == 200
    d1 = res1.json()
    assert d1["success"] is True
    assert len(d1["data"]["order_ids"]) == 30
    assert d1["data"]["focus_order_id"] == "PO-0101"

    res2 = client.post("/api/demo/load", json={"case": "day"})
    assert res2.status_code == 200
    d2 = res2.json()
    assert d2["data"]["order_ids"] == d1["data"]["order_ids"]


def test_list_orders_pagination(client):
    client.post("/api/demo/load", json={"case": "day"})
    res = client.get("/api/orders?limit=5")
    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert len(body["data"]["items"]) == 5
    assert body["data"]["next_cursor"] is not None

    cursor = body["data"]["next_cursor"]
    res_page2 = client.get(f"/api/orders?limit=5&cursor={cursor}")
    assert res_page2.status_code == 200
    body2 = res_page2.json()
    assert len(body2["data"]["items"]) == 5
    ids1 = {o["id"] for o in body["data"]["items"]}
    ids2 = {o["id"] for o in body2["data"]["items"]}
    assert not ids1.intersection(ids2)


def test_order_events(client):
    client.post("/api/demo/load", json={"case": "cod_high_risk"})
    trace.emit(
        order_id="PO-0101",
        node="test_node",
        status="ok",
        tier=Tier.local,
        summary="Test trace event",
    )
    res = client.get("/api/orders/PO-0101/events")
    assert res.status_code == 200
    data = res.json()
    assert data["success"] is True
    assert len(data["data"]) >= 1
    assert data["data"][-1]["summary"] == "Test trace event"

    res_404 = client.get("/api/orders/PO-9999/events")
    assert res_404.status_code == 200
    assert res_404.json()["success"] is False
    assert res_404.json()["error"]["code"] == ApiErrorCode.ORDER_NOT_FOUND.value


def test_ledger_totals(client):
    from app.services import ledger

    ledger.record_cod_saved("PO-0101", 200)
    ledger.record_cod_saved("PO-0101", 200)
    ledger.record_return_saved("PO-0402", 120)

    res = client.get("/api/ledger")
    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert body["data"]["total_inr"] >= 320
    assert body["data"]["by_gate"]["cod"] >= 200
    assert body["data"]["by_gate"]["returns"] >= 120


@pytest.mark.asyncio
async def test_timeout_falls_to_next_tier(fake_llm):
    fake_llm.queue(
        "explain",
        TimeoutError("Groq timeout"),
        {"reasons": ["Fallback reason 1", "Fallback reason 2"]},
    )
    out, tier, _ms = await llm.call_llm(
        role="explain",
        prompt="Explain COD risk",
        response_model=SampleExplainOutput,
        order_id="PO-0101",
        node="explain",
    )
    assert tier == Tier.gemini
    assert len(out.reasons) == 2
    assert fake_llm.calls == [("explain", "groq"), ("explain", "gemini")]


@pytest.mark.asyncio
async def test_explain_schema_retry_then_fallback(fake_llm):
    fake_llm.queue(
        "explain",
        {"invalid": "key"},
        {"still_invalid": 123},
        {"reasons": ["Valid on gemini"]},
    )
    out, tier, _ms = await llm.call_llm(
        role="explain",
        prompt="Explain risk schema retry",
        response_model=SampleExplainOutput,
        order_id="PO-0101",
        node="explain",
    )
    assert tier == Tier.gemini
    assert out.reasons == ["Valid on gemini"]
    assert fake_llm.calls == [("explain", "groq"), ("explain", "groq"), ("explain", "gemini")]


@pytest.mark.asyncio
async def test_cache_hit_skips_model(fake_llm):
    fake_llm.queue("explain", {"reasons": ["Cached reason 1", "Cached reason 2"]})
    prompt = "Unique cached prompt test"
    out1, tier1, _ = await llm.call_llm(
        role="explain",
        prompt=prompt,
        response_model=SampleExplainOutput,
        order_id="PO-0101",
        node="explain",
    )
    assert tier1 == Tier.groq
    calls_count = len(fake_llm.calls)

    out2, tier2, _ = await llm.call_llm(
        role="explain",
        prompt=f"  {prompt}  ",
        response_model=SampleExplainOutput,
        order_id="PO-0101",
        node="explain",
    )
    assert tier2 == Tier.cache
    assert out2.reasons == out1.reasons
    assert len(fake_llm.calls) == calls_count
