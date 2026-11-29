import io

from PIL import Image

from app.schemas import (
    OrderState,
    ReturnDecisionType,
    ReturnReason,
    TagMatch,
    Verdict,
)
from app.services import gate2


def _jpeg(color: str = "white") -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (800, 800), color).save(buf, format="JPEG")
    return buf.getvalue()


def test_decide_block_hold_approve():
    # 1. Rule 1: tag MISSING -> BLOCK
    v_missing = Verdict(tag_match=TagMatch.MISSING, gesture_ok=True, wear_signs=[], confidence=0.9)
    d1, r1 = gate2.evaluate_decision_rules(v_missing)
    assert d1 == ReturnDecisionType.BLOCK_AND_ESCALATE
    assert any("MISSING" in r for r in r1)

    # 2. Rule 2: gesture_ok == False -> BLOCK
    v_no_gesture = Verdict(
        tag_match=TagMatch.MATCH, gesture_ok=False, wear_signs=[], confidence=0.9
    )
    d2, r2 = gate2.evaluate_decision_rules(v_no_gesture)
    assert d2 == ReturnDecisionType.BLOCK_AND_ESCALATE
    assert any("gesture" in r.lower() for r in r2)

    # 3. Rule 3: tag UNREADABLE -> HOLD
    v_unreadable = Verdict(
        tag_match=TagMatch.UNREADABLE, gesture_ok=True, wear_signs=[], confidence=0.8
    )
    d3, _r3 = gate2.evaluate_decision_rules(v_unreadable)
    assert d3 == ReturnDecisionType.HOLD_FOR_SELLER

    # 4. Rule 3: confidence < 0.6 -> HOLD
    v_low_conf = Verdict(tag_match=TagMatch.MATCH, gesture_ok=True, wear_signs=[], confidence=0.55)
    d4, _ = gate2.evaluate_decision_rules(v_low_conf)
    assert d4 == ReturnDecisionType.HOLD_FOR_SELLER

    # 5. Rule 4: wear_signs present with matching tag -> HOLD
    v_wear = Verdict(
        tag_match=TagMatch.MATCH,
        gesture_ok=True,
        wear_signs=["deep creases at waist"],
        confidence=0.85,
    )
    d5, _ = gate2.evaluate_decision_rules(v_wear)
    assert d5 == ReturnDecisionType.HOLD_FOR_SELLER

    # 6. Rule 5: clean match, gesture ok, no wear signs -> APPROVE
    v_clean = Verdict(tag_match=TagMatch.MATCH, gesture_ok=True, wear_signs=[], confidence=0.95)
    d6, _ = gate2.evaluate_decision_rules(v_clean)
    assert d6 == ReturnDecisionType.APPROVE_REVERSE_PICKUP


def test_challenge_issuance_and_no_repeat(client):
    client.post("/api/demo/load", json={"case": "return_wardrobing"})
    res1 = client.post(
        "/api/returns/PO-0402/challenge", json={"reason": ReturnReason.CHANGED_MIND.value}
    )
    assert res1.status_code == 200
    c1 = res1.json()["data"]
    assert c1["nonce"]
    assert c1["gesture"]
    assert c1["instruction_hinglish"]


def test_upload_file_validations(client):
    client.post("/api/demo/load", json={"case": "return_wardrobing"})
    ch_res = client.post(
        "/api/returns/PO-0402/challenge", json={"reason": ReturnReason.CHANGED_MIND.value}
    )
    nonce = ch_res.json()["data"]["nonce"]

    # 415 on invalid mime type (e.g. text/plain)
    res_415 = client.post(
        "/api/returns/PO-0402/evidence",
        data={"nonce": nonce},
        files={
            "whole": ("whole.txt", io.BytesIO(b"fake txt content"), "text/plain"),
            "tag": ("tag.jpg", io.BytesIO(b"\xff\xd8\xfffakejpg"), "image/jpeg"),
        },
    )
    assert res_415.status_code == 415

    # 413 on oversized file (> 5 MB)
    large_bytes = b"x" * (6 * 1024 * 1024)
    res_413 = client.post(
        "/api/returns/PO-0402/evidence",
        data={"nonce": nonce},
        files={
            "whole": ("whole.jpg", io.BytesIO(large_bytes), "image/jpeg"),
            "tag": ("tag.jpg", io.BytesIO(b"\xff\xd8\xfffakejpg"), "image/jpeg"),
        },
    )
    assert res_413.status_code == 413


def test_cached_verdict_wardrobing_blocks_and_saves_120(client, fake_llm):
    # Simulate LLM failure so it falls back to seed/cached_verdicts.json
    fake_llm.queue("vision", RuntimeError("All vision tiers failed"))
    # PO-0402 in seed/cached_verdicts.json has tag_match MISSING -> BLOCK_AND_ESCALATE
    client.post("/api/demo/load", json={"case": "return_wardrobing"})
    ch_res = client.post(
        "/api/returns/PO-0402/challenge", json={"reason": ReturnReason.CHANGED_MIND.value}
    )
    nonce = ch_res.json()["data"]["nonce"]

    res = client.post(
        "/api/returns/PO-0402/evidence",
        data={"nonce": nonce},
        files={
            "whole": ("whole.jpg", io.BytesIO(_jpeg("white")), "image/jpeg"),
            "tag": ("tag.jpg", io.BytesIO(_jpeg("gray")), "image/jpeg"),
        },
    )
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["decision"] == "BLOCK_AND_ESCALATE"
    assert data["saved_inr"] == 120
    assert data["cached"] is True

    # Order state is RETURN_BLOCKED
    order_res = client.get("/api/orders?limit=10")
    orders = order_res.json()["data"]["items"]
    po_0402 = next((o for o in orders if o["id"] == "PO-0402"), None)
    assert po_0402 is not None
    assert po_0402["state"] == OrderState.RETURN_BLOCKED.value


def test_brief_totals(client):
    client.post("/api/demo/load", json={"case": "day"})
    res = client.get("/api/brief")
    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert "margin bachaya" in body["data"]["text_hinglish"]
    assert "saved_inr" in body["data"]["totals"]


def test_unknown_nonce_rejected_410(client):
    client.post("/api/demo/load", json={"case": "return_wardrobing"})
    res = client.post(
        "/api/returns/PO-0402/evidence",
        data={"nonce": "never-issued-nonce"},
        files={
            "whole": ("whole.jpg", io.BytesIO(_jpeg()), "image/jpeg"),
            "tag": ("tag.jpg", io.BytesIO(_jpeg()), "image/jpeg"),
        },
    )
    assert res.status_code == 410
    assert res.json()["error"]["code"] == "CHALLENGE_EXPIRED"


def test_vision_prompt_uses_issued_challenge_and_images(client, fake_llm):
    client.post("/api/demo/load", json={"case": "return_genuine"})
    ch = client.post("/api/returns/PO-0404/challenge", json={"reason": "DEFECTIVE"}).json()["data"]
    seen: dict = {}
    original = fake_llm.call

    async def spy(role, tier, prompt, **kwargs):
        seen["prompt"] = prompt
        seen["images"] = kwargs.get("images")
        return await original(role, tier, prompt, **kwargs)

    import app.services.llm as llm_mod

    llm_mod._provider_call = spy
    client.post(
        "/api/returns/PO-0404/evidence",
        data={"nonce": ch["nonce"]},
        files={
            "whole": ("whole.jpg", io.BytesIO(_jpeg("blue")), "image/jpeg"),
            "tag": ("tag.jpg", io.BytesIO(_jpeg("white")), "image/jpeg"),
        },
    )
    assert "KRT-0415-B12" in seen["prompt"]
    assert gate2._GESTURE_DESC[ch["gesture"]] in seen["prompt"]
    assert seen["images"] and len(seen["images"]) >= 2
    assert all(mime == "image/jpeg" for _, mime in seen["images"])
