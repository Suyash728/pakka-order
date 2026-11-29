"""Write-behind contract: reads never wait on Supabase; writes reach it in order."""

from app import db as db_mod
from app.db import DB


class _Recorder:
    """Minimal stand-in for the supabase client's fluent table API."""

    def __init__(self):
        self.calls: list[tuple[str, str]] = []

    def table(self, name):
        rec = self

        class _Q:
            def __init__(self):
                self.op = "select"

            def _set(self, op):
                self.op = op
                return self

            def insert(self, *_a, **_k):
                return self._set("insert")

            def upsert(self, *_a, **_k):
                return self._set("upsert")

            def update(self, *_a, **_k):
                return self._set("update")

            def delete(self, *_a, **_k):
                return self._set("delete")

            def select(self, *_a, **_k):
                return self._set("select")

            def __getattr__(self, _name):  # eq / neq / order / limit ...
                return lambda *_a, **_k: self

            def execute(self):
                rec.calls.append((name, self.op))
                return type("R", (), {"data": [{}]})()

        return _Q()


def test_reads_are_local_and_writes_are_queued(monkeypatch):
    rec = _Recorder()
    monkeypatch.setattr(DB, "get_client", classmethod(lambda cls: rec))

    order_ids, focus = DB.reset_and_load("cod_high_risk")
    assert focus == "PO-0101" and "PO-0101" in order_ids

    # Reads answer from memory: no remote select at all.
    assert DB.get_order("PO-0101")["state"] == "NEW"
    DB.list_orders(limit=5)
    DB.list_events("PO-0101")
    DB.get_ledger()

    DB.update_order_state("PO-0101", "CONVERTED_PREPAID")
    assert DB.record_ledger("PO-0101", "COD", 200) is True
    assert DB.record_ledger("PO-0101", "COD", 200) is False  # once per order and gate
    DB.add_event({"order_id": "PO-0101", "node": "finalize", "status": "ok"})

    db_mod._writer.flush()
    assert all(op != "select" for _, op in rec.calls)
    tables = [t for t, _ in rec.calls]
    # Reset runs first (deletes before the orders upsert), then the writes in submit order.
    assert tables.index("order_events") < tables.index("orders")
    expected_tail = [("orders", "update"), ("ledger", "insert"), ("order_events", "insert")]
    assert rec.calls[-3:] == expected_tail
    assert DB.get_ledger()["total_inr"] == 200
