"""Database client and repository layer for Pakka Order.

Uses Supabase service role client when credentials are present, with complete
process-isolated in-memory fallback for offline test suites and fast demos.
"""

from __future__ import annotations

import json
import logging
import os
import queue
import threading
import time
from collections.abc import Callable
from datetime import UTC, datetime
from functools import lru_cache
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
_log = logging.getLogger("pakka.db")


@lru_cache(maxsize=1)
def _cached_supabase_client(url: str, key: str):
    """One client per process: reuse its HTTP connection, not a TLS handshake per query."""
    try:
        from supabase import create_client

        return create_client(url, key)
    except Exception:
        return None


def _get_supabase_client():
    url = os.environ.get("SUPABASE_URL", "").strip()
    key = (
        os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or os.environ.get("SUPABASE_SERVICE_KEY") or ""
    ).strip()
    if not url or not key:
        return None
    return _cached_supabase_client(url, key)


class _SupabaseWriter:
    """Write-behind queue: one daemon thread applies Supabase writes in order.

    The in-memory store answers every read instantly; Supabase still receives every row
    (for Realtime and persistence) without blocking the request or the event loop.
    """

    def __init__(self) -> None:
        self._q: queue.Queue[Callable[[Any], None]] = queue.Queue()
        self._thread: threading.Thread | None = None
        self._lock = threading.Lock()

    def submit(self, client: Any, op: Callable[[Any], None]) -> None:
        if client is None:
            return
        with self._lock:
            if self._thread is None or not self._thread.is_alive():
                self._thread = threading.Thread(
                    target=self._run, name="supabase-writer", daemon=True
                )
                self._thread.start()
        self._q.put(lambda: op(client))

    def _run(self) -> None:
        while True:
            job = self._q.get()
            try:
                job()
            except Exception as exc:  # never let a remote write break the demo
                _log.warning("supabase write failed: %s", type(exc).__name__)
            finally:
                self._q.task_done()

    def flush(self, timeout: float = 5.0) -> None:
        """Wait (bounded) for queued writes; used by tests and shutdown."""
        end = time.monotonic() + timeout
        while self._q.unfinished_tasks and time.monotonic() < end:
            time.sleep(0.01)


_writer = _SupabaseWriter()
_STANDARD_CASES = ("PO-0101", "PO-0402", "PO-0403", "PO-0404")


class DB:
    """Repository: in-memory store is authoritative for reads; Supabase is written behind."""

    _static_seeded = False

    @classmethod
    def get_client(cls):
        return _get_supabase_client()

    @classmethod
    def submit_write(cls, op: Callable[[Any], None]) -> None:
        _writer.submit(cls.get_client(), op)

    @classmethod
    def reset_and_load(cls, case: str) -> tuple[list[str], str]:
        cases_file = _SEED_DIR / "cases.json"
        cases_data = json.loads(cases_file.read_text()) if cases_file.exists() else {}
        order_ids: list[str] = cases_data.get(case, [])
        focus_order_id = order_ids[0] if order_ids else "PO-0101"

        _in_memory_db.reset_seed()
        all_orders = list(_in_memory_db.orders.values())
        if case == "day":
            filtered = [o for o in all_orders if o["id"] in order_ids]
        else:
            filtered = [o for o in all_orders if o["id"] in order_ids or o["id"] in _STANDARD_CASES]

        seen = set()
        deduped = []
        for o in filtered:
            if o["id"] not in seen:
                seen.add(o["id"])
                deduped.append(o)

        with _in_memory_db.lock:
            _in_memory_db.orders = {o["id"]: o for o in deduped}

        rows = [dict(o) for o in deduped]
        sellers = list(_in_memory_db.sellers.values())
        catalog = list(_in_memory_db.catalog.values())
        seed_static = not cls._static_seeded
        cls._static_seeded = True

        def remote_reset(client: Any) -> None:
            # Reverse foreign-key order; batched upserts (one round trip per table).
            client.table("ledger").delete().neq("id", 0).execute()
            client.table("return_audits").delete().neq("id", 0).execute()
            client.table("challenges").delete().neq("nonce", "").execute()
            client.table("order_events").delete().neq("id", 0).execute()
            client.table("orders").delete().eq("seller_id", "demo-seller").execute()
            if seed_static:
                if sellers:
                    client.table("sellers").upsert(sellers).execute()
                if catalog:
                    client.table("catalog").upsert(catalog).execute()
            if rows:
                client.table("orders").upsert(rows).execute()

        cls.submit_write(remote_reset)
        return [o["id"] for o in deduped], focus_order_id

    @classmethod
    def list_orders(
        cls, state: str | None = None, limit: int = 20, cursor: str | None = None
    ) -> tuple[list[dict], str | None]:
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
        update_data: dict[str, Any] = {
            "state": str(new_state.value if isinstance(new_state, OrderState) else new_state),
            "updated_at": datetime.now(UTC).isoformat(),
        }
        if risk_score is not None:
            update_data["risk_score"] = risk_score
        if risk_band is not None:
            update_data["risk_band"] = risk_band

        with _in_memory_db.lock:
            order = _in_memory_db.orders.get(order_id)
            if order:
                order.update(update_data)
        payload = dict(update_data)
        cls.submit_write(lambda c: c.table("orders").update(payload).eq("id", order_id).execute())
        return order

    @classmethod
    def list_events(cls, order_id: str) -> list[dict]:
        with _in_memory_db.lock:
            return [e for e in _in_memory_db.order_events if e["order_id"] == order_id]

    @classmethod
    def add_event(cls, event: dict) -> None:
        with _in_memory_db.lock:
            _in_memory_db.order_events.append(event)
        row = dict(event)
        cls.submit_write(lambda c: c.table("order_events").insert(row).execute())

    @classmethod
    def get_ledger(cls) -> dict:
        with _in_memory_db.lock:
            rows = list(_in_memory_db.ledger)
        cod_saved = sum(r["saved_inr"] for r in rows if r["gate"] == "COD")
        return_saved = sum(r["saved_inr"] for r in rows if r["gate"] == "RETURN")
        return {
            "total_inr": cod_saved + return_saved,
            "by_gate": {"cod": cod_saved, "returns": return_saved},
        }

    @classmethod
    def record_ledger(cls, order_id: str, gate: str, saved_inr: int) -> bool:
        """Add ledger row if not already added for this order & gate."""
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
        payload = {"order_id": order_id, "gate": gate, "saved_inr": saved_inr}
        cls.submit_write(lambda c: c.table("ledger").insert(payload).execute())
        return True
