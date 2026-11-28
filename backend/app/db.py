"""Database client and repository layer for Pakka Order.

Uses Supabase service role client when credentials are present, with complete
process-isolated in-memory fallback for offline test suites and fast demos.
"""

from __future__ import annotations

import json
import os
import threading
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from app.schemas import OrderState

_SEED_DIR = Path(__file__).resolve().parents[2] / "seed"


class InMemoryDB:
    def __init__(self) -> None:
        self.lock = threading.RLock()
        self.sellers: dict[str, dict[str, Any]] = {}
        self.catalog: dict[str, dict[str, Any]] = {}
        self.orders: dict[str, dict[str, Any]] = {}
        self.order_events: list[dict[str, Any]] = []
        self.challenges: dict[str, dict[str, Any]] = {}
        self.return_audits: list[dict[str, Any]] = []
        self.ledger: list[dict[str, Any]] = []
        self._load_seed_defaults()

    def _load_seed_defaults(self) -> None:
        with self.lock:
            # Sellers
            sellers_file = _SEED_DIR / "sellers.json"
            if sellers_file.exists():
                for s in json.loads(sellers_file.read_text()):
                    self.sellers[s["id"]] = s

            # Catalog
            cat_file = _SEED_DIR / "catalog.json"
            if cat_file.exists():
                for c in json.loads(cat_file.read_text()):
                    self.catalog[c["sku"]] = c

            # Orders
            orders_file = _SEED_DIR / "orders.json"
            if orders_file.exists():
                for o in json.loads(orders_file.read_text()):
                    self.orders[o["id"]] = dict(o)

    def reset_seed(self) -> None:
        with self.lock:
            self.order_events.clear()
            self.challenges.clear()
            self.return_audits.clear()
            self.ledger.clear()
            self.orders.clear()
            self.catalog.clear()
            self.sellers.clear()
            self._load_seed_defaults()


_in_memory_db = InMemoryDB()


def _get_supabase_client():
    url = os.environ.get("SUPABASE_URL", "").strip()
    key = (
        os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or os.environ.get("SUPABASE_SERVICE_KEY") or ""
    ).strip()
    if not url or not key:
        return None
    try:
        from supabase import create_client

        return create_client(url, key)
    except Exception:
        return None


class DB:
    """Wrapper that talks to Supabase if configured, otherwise uses InMemoryDB."""

    @classmethod
    def get_client(cls):
        return _get_supabase_client()

    @classmethod
    def reset_and_load(cls, case: str) -> tuple[list[str], str]:
        cases_file = _SEED_DIR / "cases.json"
        cases_data = json.loads(cases_file.read_text()) if cases_file.exists() else {}
        order_ids: list[str] = cases_data.get(case, [])
        focus_order_id = order_ids[0] if order_ids else "PO-0101"

        client = cls.get_client()
        if client:
            try:
                # Truncate demo-seller rows in reverse foreign key order
                client.table("ledger").delete().neq("id", 0).execute()
                client.table("return_audits").delete().neq("id", 0).execute()
                client.table("challenges").delete().neq("nonce", "").execute()
                client.table("order_events").delete().neq("id", 0).execute()
                client.table("orders").delete().eq("seller_id", "demo-seller").execute()

                # Reinsert sellers & catalog
                sellers_data = json.loads((_SEED_DIR / "sellers.json").read_text())
                for s in sellers_data:
                    client.table("sellers").upsert(s).execute()

                cat_data = json.loads((_SEED_DIR / "catalog.json").read_text())
                for c in cat_data:
                    client.table("catalog").upsert(c).execute()

                all_orders = json.loads((_SEED_DIR / "orders.json").read_text())
                if case == "day":
                    orders_to_insert = [o for o in all_orders if o["id"] in order_ids]
                else:
                    standard_cases = ("PO-0101", "PO-0402", "PO-0403", "PO-0404")
                    orders_to_insert = [
                        o for o in all_orders if o["id"] in order_ids or o["id"] in standard_cases
                    ]

                seen = set()
                deduped = []
                for o in orders_to_insert:
                    if o["id"] not in seen:
                        seen.add(o["id"])
                        deduped.append(o)

                for chunk_idx in range(0, len(deduped), 50):
                    chunk = deduped[chunk_idx : chunk_idx + 50]
                    client.table("orders").upsert(chunk).execute()

                return [o["id"] for o in deduped], focus_order_id
            except Exception:
                pass

        # In-memory implementation
        _in_memory_db.reset_seed()
        all_orders = list(_in_memory_db.orders.values())
        if case == "day":
            filtered = [o for o in all_orders if o["id"] in order_ids]
        else:
            standard_cases = ("PO-0101", "PO-0402", "PO-0403", "PO-0404")
            filtered = [o for o in all_orders if o["id"] in order_ids or o["id"] in standard_cases]

        seen = set()
        deduped = []
        for o in filtered:
            if o["id"] not in seen:
                seen.add(o["id"])
                deduped.append(o)

        with _in_memory_db.lock:
            _in_memory_db.orders = {o["id"]: o for o in deduped}

        return [o["id"] for o in deduped], focus_order_id

    @classmethod
    def list_orders(
        cls, state: str | None = None, limit: int = 20, cursor: str | None = None
    ) -> tuple[list[dict], str | None]:
        client = cls.get_client()
        if client:
            try:
                query = client.table("orders").select("*").eq("seller_id", "demo-seller")
                if state:
                    query = query.eq("state", state)
                query = query.order("placed_at", desc=True)
                if cursor:
                    query = query.lt("placed_at", cursor)
                query = query.limit(limit + 1)
                res = query.execute()
                items = res.data or []
                next_cursor = None
                if len(items) > limit:
                    next_cursor = items[limit - 1]["placed_at"]
                    items = items[:limit]
                return items, next_cursor
            except Exception:
                pass

        with _in_memory_db.lock:
            items = list(_in_memory_db.orders.values())
        if state:
            items = [o for o in items if o.get("state") == state]
        items.sort(key=lambda x: str(x.get("placed_at", "")), reverse=True)
        if cursor:
            items = [o for o in items if str(o.get("placed_at", "")) < cursor]
        next_cursor = None
        if len(items) > limit:
            next_cursor = str(items[limit - 1].get("placed_at"))
            items = items[:limit]
        return items, next_cursor

    @classmethod
    def get_order(cls, order_id: str) -> dict | None:
        client = cls.get_client()
        if client:
            try:
                res = client.table("orders").select("*").eq("id", order_id).maybe_single().execute()
                if res.data:
                    return res.data
            except Exception:
                pass

        with _in_memory_db.lock:
            return _in_memory_db.orders.get(order_id)

    @classmethod
    def update_order_state(
        cls,
        order_id: str,
        new_state: OrderState | str,
        risk_score: int | None = None,
        risk_band: str | None = None,
    ) -> dict | None:
        client = cls.get_client()
        update_data: dict[str, Any] = {
            "state": str(new_state.value if isinstance(new_state, OrderState) else new_state),
            "updated_at": datetime.now(UTC).isoformat(),
        }
        if risk_score is not None:
            update_data["risk_score"] = risk_score
        if risk_band is not None:
            update_data["risk_band"] = risk_band

        if client:
            try:
                res = client.table("orders").update(update_data).eq("id", order_id).execute()
                if res.data:
                    return res.data[0]
            except Exception:
                pass

        with _in_memory_db.lock:
            order = _in_memory_db.orders.get(order_id)
            if order:
                order.update(update_data)
                return order
        return None

    @classmethod
    def list_events(cls, order_id: str) -> list[dict]:
        client = cls.get_client()
        if client:
            try:
                res = (
                    client.table("order_events")
                    .select("*")
                    .eq("order_id", order_id)
                    .order("created_at", desc=False)
                    .execute()
                )
                if res.data is not None:
                    return res.data
            except Exception:
                pass

        with _in_memory_db.lock:
            return [e for e in _in_memory_db.order_events if e["order_id"] == order_id]

    @classmethod
    def add_event(cls, event: dict) -> None:
        client = cls.get_client()
        if client:
            try:
                client.table("order_events").insert(event).execute()
                return
            except Exception:
                pass

        with _in_memory_db.lock:
            _in_memory_db.order_events.append(event)

    @classmethod
    def get_ledger(cls) -> dict:
        client = cls.get_client()
        if client:
            try:
                res = client.table("ledger").select("*").execute()
                rows = res.data or []
                cod_saved = sum(r["saved_inr"] for r in rows if r["gate"] == "COD")
                return_saved = sum(r["saved_inr"] for r in rows if r["gate"] == "RETURN")
                return {
                    "total_inr": cod_saved + return_saved,
                    "by_gate": {
                        "cod": cod_saved,
                        "returns": return_saved,
                    },
                }
            except Exception:
                pass

        with _in_memory_db.lock:
            rows = _in_memory_db.ledger
            cod_saved = sum(r["saved_inr"] for r in rows if r["gate"] == "COD")
            return_saved = sum(r["saved_inr"] for r in rows if r["gate"] == "RETURN")
            return {
                "total_inr": cod_saved + return_saved,
                "by_gate": {
                    "cod": cod_saved,
                    "returns": return_saved,
                },
            }

    @classmethod
    def record_ledger(cls, order_id: str, gate: str, saved_inr: int) -> bool:
        """Add ledger row if not already added for this order & gate."""
        client = cls.get_client()
        if client:
            try:
                payload = {"order_id": order_id, "gate": gate, "saved_inr": saved_inr}
                res = client.table("ledger").insert(payload).execute()
                return bool(res.data)
            except Exception:
                return False

        with _in_memory_db.lock:
            for entry in _in_memory_db.ledger:
                if entry["order_id"] == order_id and entry["gate"] == gate:
                    return False
            _in_memory_db.ledger.append(
                {
                    "order_id": order_id,
                    "gate": gate,
                    "saved_inr": saved_inr,
                    "created_at": datetime.now(UTC).isoformat(),
                }
            )
            return True
