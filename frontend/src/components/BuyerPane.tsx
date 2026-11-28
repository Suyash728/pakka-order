"use client";

import React from "react";
import { Order } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatINR } from "@/components/LedgerCounter";

interface BuyerPaneProps {
  orders: Order[];
  selectedOrderId?: string;
  onSelectOrder?: (order: Order) => void;
  loading?: boolean;
}

export function BuyerPane({
  orders,
  selectedOrderId,
  onSelectOrder,
  loading = false,
}: BuyerPaneProps) {
  return (
    <section
      aria-label="Buyer chat"
      className="flex flex-col h-full bg-background border rounded-lg overflow-hidden"
    >
      <div className="p-3 border-b bg-muted/20 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">Buyer Orders</h2>
        <Badge variant="secondary" className="text-xs">
          {orders.length} Orders
        </Badge>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {loading ? (
          <div className="text-xs text-muted-foreground text-center py-6">
            Loading orders...
          </div>
        ) : orders.length === 0 ? (
          <div className="text-xs text-muted-foreground text-center py-6">
            No orders loaded. Click a demo case above.
          </div>
        ) : (
          orders.map((o) => {
            const isSelected = o.id === selectedOrderId;
            return (
              <Card
                key={o.id}
                tabIndex={0}
                role="button"
                aria-pressed={isSelected}
                onClick={() => onSelectOrder?.(o)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    onSelectOrder?.(o);
                  }
                }}
                className={`cursor-pointer transition-colors hover:border-primary focus:outline-none focus:ring-2 focus:ring-primary ${
                  isSelected ? "border-primary bg-primary/5" : ""
                }`}
              >
                <CardHeader className="p-3 pb-1 flex flex-row items-center justify-between">
                  <CardTitle className="text-xs font-bold text-foreground">
                    {o.id} · {o.sku}
                  </CardTitle>
                  <Badge
                    variant={
                      o.state === "CONVERTED_PREPAID" || o.state === "SHIP_VERIFIED"
                        ? "default"
                        : o.state.includes("BLOCK")
                        ? "destructive"
                        : "secondary"
                    }
                    className="text-[10px]"
                  >
                    {o.state}
                  </Badge>
                </CardHeader>
                <CardContent className="p-3 pt-1 text-xs space-y-1">
                  <div className="font-medium text-foreground truncate">{o.title}</div>
                  <div className="flex justify-between text-muted-foreground text-[11px]">
                    <span>{formatINR(o.value_inr)} ({o.payment})</span>
                    <span>{o.pincode}</span>
                  </div>
                  <div className="text-[10px] text-muted-foreground truncate">
                    {o.address}
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </section>
  );
}
