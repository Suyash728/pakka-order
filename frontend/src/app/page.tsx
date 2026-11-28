"use client";

import { useEffect, useState } from "react";
import { api, Ledger, Order, TraceEvent } from "@/lib/api";
import { SampleCaseBar } from "@/components/SampleCaseBar";
import { LedgerCounter } from "@/components/LedgerCounter";
import { BuyerPane } from "@/components/BuyerPane";
import { TracePanel } from "@/components/TracePanel";
import { SellerPane } from "@/components/SellerPane";
import { subscribeToEvents, subscribeToLedger } from "@/lib/supabase";

export default function Home() {
  const [activeCase, setActiveCase] = useState("day");
  const [loading, setLoading] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [events, setEvents] = useState<TraceEvent[]>([]);
  const [ledger, setLedger] = useState<Ledger>({
    total_inr: 0,
    by_gate: { cod: 0, returns: 0 },
  });

  const fetchLedger = async () => {
    try {
      const res = await api.getLedger();
      setLedger(res);
    } catch {
      // Offline or mock
    }
  };

  const handleSelectCase = async (caseId: string) => {
    setActiveCase(caseId);
    setLoading(true);
    try {
      const result = await api.loadDemo(caseId);
      const ordersPage = await api.listOrders(30);
      setOrders(ordersPage.items);

      const focus =
        ordersPage.items.find((o) => o.id === result.focus_order_id) ||
        ordersPage.items[0] ||
        null;
      setSelectedOrder(focus);

      if (focus) {
        try {
          const evs = await api.getOrderEvents(focus.id);
          setEvents(evs);
        } catch {
          setEvents([]);
        }
      }

      await fetchLedger();
    } catch (err) {
      console.error("Failed to load demo case:", err);
    } finally {
      setLoading(false);
    }
  };

  // Initial load
  useEffect(() => {
    let mounted = true;

    const loadInitial = async () => {
      setLoading(true);
      try {
        const result = await api.loadDemo("day");
        const ordersPage = await api.listOrders(30);
        if (!mounted) return;
        setOrders(ordersPage.items);

        const focus =
          ordersPage.items.find((o) => o.id === result.focus_order_id) ||
          ordersPage.items[0] ||
          null;
        setSelectedOrder(focus);

        if (focus) {
          try {
            const evs = await api.getOrderEvents(focus.id);
            if (mounted) setEvents(evs);
          } catch {
            if (mounted) setEvents([]);
          }
        }

        const ledgerRes = await api.getLedger().catch(() => null);
        if (mounted && ledgerRes) {
          setLedger(ledgerRes);
        }
      } catch (err) {
        console.error("Initial load failed:", err);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    void loadInitial();

    // Supabase realtime subscriptions
    const eventsChannel = subscribeToEvents((newEv: unknown) => {
      setEvents((prev) => [...prev, newEv as TraceEvent]);
    });

    const ledgerChannel = subscribeToLedger(() => {
      fetchLedger();
    });

    // 5s polling fallback for ledger
    const interval = setInterval(fetchLedger, 5000);

    return () => {
      mounted = false;
      clearInterval(interval);
      eventsChannel?.unsubscribe();
      ledgerChannel?.unsubscribe();
    };
  }, []);

  return (
    <main className="min-h-screen bg-background flex flex-col p-4 md:p-6 gap-4 max-w-[1600px] mx-auto">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b pb-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-foreground">
            Pakka Order · AI COD & Return Shield
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Checking risky orders twice: Gate 1 COD Shield & Gate 2 Proof-of-Item challenge.
          </p>
        </div>
        <div className="w-full md:w-auto">
          <LedgerCounter
            totalInr={ledger.total_inr}
            codInr={ledger.by_gate.cod}
            returnsInr={ledger.by_gate.returns}
          />
        </div>
      </header>

      <SampleCaseBar
        activeCase={activeCase}
        onSelectCase={handleSelectCase}
        loading={loading}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 flex-1 min-h-[600px]">
        <BuyerPane
          orders={orders}
          selectedOrderId={selectedOrder?.id}
          onSelectOrder={(ord) => {
            setSelectedOrder(ord);
            api.getOrderEvents(ord.id).then(setEvents).catch(() => setEvents([]));
          }}
          loading={loading}
        />

        <TracePanel events={events} />

        <SellerPane selectedOrder={selectedOrder} />
      </div>
    </main>
  );
}
