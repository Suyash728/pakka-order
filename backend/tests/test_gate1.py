from app.schemas import OrderState, OverrideDecision, RiskBand
from app.services import rules


def test_rules_bands():
    po_0101 = {
        "pincode": "400706",
        "address": "near Hanuman mandir, Nerul",
        "value_inr": 2900,
        "placed_at": "2026-11-22T01:47:00+05:30",
        "payment": "COD",
        "buyer_masked": "R***t, +91 99xxxxxx88",
    }
    _signals, score, band = rules.calculate_signals(po_0101, seller_aov=1400)
    assert score >= 60
    assert band == RiskBand.HIGH

    clean_order = {
        "pincode": "560034",
        "address": "Flat 402, Sunshine Apartments, 5th Cross Road, Koramangala",
        "value_inr": 999,
        "placed_at": "2026-11-22T14:30:00+05:30",
        "payment": "PREPAID",
        "buyer_masked": "A***a, +91 98xxxxxx12",
    }
    _, score_low, band_low = rules.calculate_signals(clean_order, seller_aov=1400)
    assert score_low < 35
    assert band_low == RiskBand.LOW

    medium_order = {
        "pincode": "110031",
        "address": "near Shanti post office, Delhi",
        "value_inr": 1200,
        "placed_at": "2026-11-22T15:00:00+05:30",
        "payment": "COD",
        "buyer_masked": "K***r, +91 98xxxxxx33",
    }
    _, score_med, band_med = rules.calculate_signals(medium_order, seller_aov=1400)
    assert 35 <= score_med < 60
    assert band_med == RiskBand.MEDIUM


def test_score_order_e2e(client, fake_llm):
    client.post("/api/demo/load", json={"case": "cod_high_risk"})
    fake_llm.queue(
        "explain",
        {
            "reasons": [
                "Pincode 400706 has frequent delivery returns.",
                "Address lacks flat or house number.",
            ]
        },
    )
    res = client.post("/api/orders/PO-0101/score")
    assert res.status_code == 200
    data = res.json()
    assert data["success"] is True
    assert data["data"]["band"] in ("HIGH", "MEDIUM")
    assert len(data["data"]["reasons"]) == 2
    assert len(data["data"]["signals"]) >= 2
    assert data["data"]["state"] == OrderState.HOLD_FOR_REVIEW.value


def test_nudge_has_amount_and_link(client, fake_llm):
    client.post("/api/demo/load", json={"case": "cod_high_risk"})
    fake_llm.queue(
        "copy",
        {
            "text": (
                "Namaste! Apka order confirm karein aur ₹25 discount payein via UPI. "
                "Order aaj hi dispatch hoga! 🙏"
            )
        },
    )
    res = client.post("/api/orders/PO-0101/nudge")
    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert body["data"]["discount_inr"] == 25
    assert "upi://pay" in body["data"]["upi_link"]
    assert "₹25" in body["data"]["message_hinglish"]


def test_pay_converts_and_ledger_once(client):
    client.post("/api/demo/load", json={"case": "cod_high_risk"})
    res1 = client.post("/api/orders/PO-0101/pay")
    assert res1.status_code == 200
    d1 = res1.json()
    assert d1["success"] is True
    assert d1["data"]["state"] == OrderState.CONVERTED_PREPAID.value
    assert d1["data"]["saved_inr"] == 200

    res2 = client.post("/api/orders/PO-0101/pay")
    assert res2.status_code == 409
    assert res2.json()["success"] is False
    assert res2.json()["error"]["code"] == "INVALID_STATE"


def test_override_writes_event(client):
    client.post("/api/demo/load", json={"case": "cod_high_risk"})
    res = client.post(
        "/api/orders/PO-0101/override",
        json={"decision": OverrideDecision.SHIP.value, "note": "Verified by seller over phone"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["success"] is True
    assert data["data"]["state"] == OrderState.SHIP_VERIFIED.value

    events_res = client.get("/api/orders/PO-0101/events")
    events = events_res.json()["data"]
    override_event = next((e for e in events if e["node"] == "seller_override"), None)
    assert override_event is not None
    assert "Verified by seller" in override_event["summary"]


def test_illegal_transition_409(client):
    client.post("/api/demo/load", json={"case": "return_wardrobing"})
    res = client.post("/api/orders/PO-0402/pay")
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "INVALID_STATE"


def test_score_rate_limited_with_envelope(client, fake_llm, monkeypatch):
    monkeypatch.setenv("RATE_LIMIT", "2/minute")
    client.post("/api/demo/load", json={"case": "day"})
    codes = [client.post(f"/api/orders/PO-10{n:02d}/score").status_code for n in range(3)]
    assert codes[-1] == 429
    body = client.post("/api/orders/PO-1003/score").json()
    assert body["success"] is False
    assert body["error"]["code"] == "RATE_LIMITED"
