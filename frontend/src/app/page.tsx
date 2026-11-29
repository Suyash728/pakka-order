"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  api,
  type Brief,
  type Ledger,
  type Order,
  type OverrideDecision,
  type ReturnReason,
  type Tier,
  type TraceEvent,
} from "@/lib/api";
import type { OrderFlow } from "@/lib/flow";
import { TIER_LABEL } from "@/lib/labels";
import { SampleCaseBar } from "@/components/SampleCaseBar";
import { LedgerCounter } from "@/components/LedgerCounter";
import { BuyerPane } from "@/components/BuyerPane";
import { TracePanel } from "@/components/TracePanel";
import { SellerPane } from "@/components/SellerPane";
import { subscribeToEvents, subscribeToLedger } from "@/lib/supabase";

type Busy = "score" | "nudge" | "pay" | "challenge" | "evidence" | "override" | null;

const BUSY_TEXT: Record<Exclude<Busy, null>, string> = {
  score: "Scoring COD risk…",
  nudge: "Writing the buyer nudge…",
  pay: "Confirming UPI payment…",
  challenge: "Issuing a live challenge…",
  evidence: "Auditing return photos…",
  override: "Applying your override…",
};

const EMPTY_FLOW: OrderFlow = {};

const HERO_ORDERS = ["PO-0101", "PO-0402", "PO-0403", "PO-0404"];

function sortOrders(items: Order[]) {
  const rank = (o: Order) => {
    const i = HERO_ORDERS.indexOf(o.id);
    return i === -1 ? HERO_ORDERS.length : i;
  };
  return [...items].sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
}

function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : "Something went wrong. Try again.";
}

export default function Home() {
  const [activeCase, setActiveCase] = useState("day");
  const [loading, setLoading] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [events, setEvents] = useState<TraceEvent[]>([]);
  const [ledger, setLedger] = useState<Ledger>({ total_inr: 0, by_gate: { cod: 0, returns: 0 } });
  const [brief, setBrief] = useState<Brief | null>(null);
  const [flows, setFlows] = useState<Record<string, OrderFlow>>({});
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<{ pane: "buyer" | "seller"; message: string } | null>(null);
  const [tiers, setTiers] = useState<Tier[] | null>(null);

  const selectedRef = useRef<string | null>(null);
  const loadTokenRef = useRef(0);
  const selectedOrder = orders.find((o) => o.id === selectedId) ?? null;

  const patchFlow = (id: string, patch: Partial<OrderFlow>) =>
    setFlows((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  const patchOrderState = (id: string, state: string) =>
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, state } : o)));

  const fetchLedger = useCallback(async () => {
    try {
      setLedger(await api.getLedger());
    } catch {
      // keep the last known value
    }
  }, []);

  const fetchBrief = useCallback(async () => {
    try {
      setBrief(await api.getBrief());
    } catch {
      // brief is optional
    }
  }, []);

  const eventsSeqRef = useRef(0);
  const fetchEvents = useCallback(async (id: string) => {
    // Polls can overlap; only the newest request may update the trace.
    const seq = ++eventsSeqRef.current;
    try {
      const evs = await api.getOrderEvents(id);
      if (seq === eventsSeqRef.current && selectedRef.current === id) setEvents(evs);
    } catch {
      // keep the last good trace on a transient error
    }
  }, []);

  const refreshAfterAction = useCallback(
    async (id: string) => {
      await Promise.all([fetchEvents(id), fetchLedger(), fetchBrief()]);
    },
    [fetchEvents, fetchLedger, fetchBrief],
  );

  const loadCase = useCallback(
    async (caseId: string) => {
      const token = ++loadTokenRef.current;
      setActiveCase(caseId);
      setLoading(true);
      setError(null);
      try {
        const result = await api.loadDemo(caseId);
        const page = await api.listOrders(30);
        // A newer case was picked while this one loaded: drop the stale result.
        if (token !== loadTokenRef.current) return;
        setOrders(sortOrders(page.items));
        setFlows({});
        const focus =
          page.items.find((o) => o.id === result.focus_order_id) ?? page.items[0] ?? null;
        setSelectedId(focus?.id ?? null);
        selectedRef.current = focus?.id ?? null;
        setEvents([]);
        if (focus) await fetchEvents(focus.id);
        await Promise.all([fetchLedger(), fetchBrief()]);
      } catch (err) {
        if (token === loadTokenRef.current) setError({ pane: "buyer", message: errorMessage(err) });
      } finally {
        if (token === loadTokenRef.current) setLoading(false);
      }
    },
    [fetchEvents, fetchLedger, fetchBrief],
  );

  /** Run an action with a busy flag; poll the trace while it runs so steps appear live. */
  const run = useCallback(
    async (
      kind: Exclude<Busy, null>,
      id: string,
      pane: "buyer" | "seller",
      fn: () => Promise<void>,
    ) => {
      setBusy(kind);
      setError(null);
      const poll = setInterval(() => void fetchEvents(id), 1200);
      try {
        await fn();
      } catch (err) {
        setError({ pane, message: errorMessage(err) });
      } finally {
        clearInterval(poll);
        setBusy(null);
        await refreshAfterAction(id);
      }
    },
    [fetchEvents, refreshAfterAction],
  );

  const handleRunCodCheck = (order: Order) =>
    run("score", order.id, "seller", async () => {
      const risk = await api.scoreOrder(order.id);
      patchFlow(order.id, { risk });
      patchOrderState(order.id, risk.state);
      if (risk.band !== "LOW") {
        setBusy("nudge");
        const nudge = await api.nudgeOrder(order.id);
        patchFlow(order.id, { nudge });
      }
    });

  const handlePay = (order: Order) =>
    run("pay", order.id, "buyer", async () => {
      const paid = await api.payOrder(order.id);
      patchFlow(order.id, { paid });
      patchOrderState(order.id, paid.state);
    });

  const handleOverride = (order: Order, decision: OverrideDecision) =>
    run("override", order.id, "seller", async () => {
      const res = await api.overrideOrder(order.id, decision);
      patchFlow(order.id, { override: res });
      patchOrderState(order.id, res.state);
    });

  const handleRequestReturn = (order: Order, reason: ReturnReason) =>
    run("challenge", order.id, "buyer", async () => {
      const challenge = await api.issueChallenge(order.id, reason);
      patchFlow(order.id, { challenge, returnReason: reason, decision: undefined });
      patchOrderState(order.id, "CHALLENGE_ISSUED");
    });

  const handleSubmitEvidence = (order: Order, whole: File, tag: File) => {
    const nonce = flows[order.id]?.challenge?.nonce;
    if (!nonce) return;
    return run("evidence", order.id, "buyer", async () => {
      const decision = await api.submitEvidence(order.id, nonce, whole, tag);
      patchFlow(order.id, { decision });
      const state =
        decision.decision === "BLOCK_AND_ESCALATE"
          ? "RETURN_BLOCKED"
          : decision.decision === "HOLD_FOR_SELLER"
            ? "RETURN_HOLD"
            : "RETURN_APPROVED";
      patchOrderState(order.id, state);
    });
  };

  // Initial load + live feeds
  useEffect(() => {
    const first = setTimeout(() => void loadCase("day"), 0);
    api
      .health()
      .then((h) => setTiers(h.tiers_up))
      .catch(() => setTiers([]));

    const eventsChannel = subscribeToEvents((raw: unknown) => {
      const ev = raw as TraceEvent;
      if (ev?.order_id && ev.order_id === selectedRef.current) {
        setEvents((prev) => [...prev, ev]);
      }
    });
    const ledgerChannel = subscribeToLedger(() => void fetchLedger());
    const interval = setInterval(() => void fetchLedger(), 5000);

    return () => {
      clearTimeout(first);
      clearInterval(interval);
      eventsChannel?.unsubscribe();
      ledgerChannel?.unsubscribe();
    };
  }, [loadCase, fetchLedger]);

  const selectOrder = (o: Order) => {
    setSelectedId(o.id);
    selectedRef.current = o.id;
    setError(null);
    setEvents([]);
    void fetchEvents(o.id);
  };

  const flow = selectedId ? (flows[selectedId] ?? EMPTY_FLOW) : EMPTY_FLOW;

  return (
    <main className="mx-auto flex min-h-screen max-w-[1600px] flex-col gap-4 p-4 lg:h-screen lg:p-5">
      <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary md:text-3xl">
            Pakka Order
          </h1>
          <p className="text-sm text-muted-foreground">
            Checks every risky order twice: before a COD order ships, and before a return pickup is
            booked.
          </p>
          {tiers && (
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span>Models up:</span>
              {tiers.length === 0 ? (
                <span className="font-semibold text-madder">server unreachable</span>
              ) : (
                tiers.map((t) => (
                  <span key={t} className="inline-flex items-center gap-1">
                    <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-leaf" />
                    {TIER_LABEL[t] ?? t}
                  </span>
                ))
              )}
            </p>
          )}
        </div>
        <LedgerCounter
          totalInr={ledger.total_inr}
          codInr={ledger.by_gate.cod}
          returnsInr={ledger.by_gate.returns}
        />
      </header>

      <SampleCaseBar activeCase={activeCase} onSelectCase={loadCase} loading={loading} />

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[1.1fr_0.9fr_1fr] [&>section]:min-h-[520px] lg:[&>section]:min-h-0">
        <BuyerPane
          orders={orders}
          selectedOrderId={selectedId ?? undefined}
          onSelectOrder={selectOrder}
          loading={loading}
          flow={flow}
          busy={busy ?? (loading ? "loading" : null)}
          error={error?.pane === "buyer" ? error.message : null}
          onPay={handlePay}
          onRequestReturn={handleRequestReturn}
          onSubmitEvidence={handleSubmitEvidence}
        />

        <TracePanel events={events} orderId={selectedId} busy={busy ? BUSY_TEXT[busy] : null} />

        <SellerPane
          selectedOrder={selectedOrder}
          flow={flow}
          brief={brief}
          busy={busy ?? (loading ? "loading" : null)}
          error={error?.pane === "seller" ? error.message : null}
          onRunCodCheck={handleRunCodCheck}
          onOverride={handleOverride}
          onRefreshBrief={() => void fetchBrief()}
        />
      </div>
    </main>
  );
}
