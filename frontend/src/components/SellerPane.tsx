"use client";

import React from "react";
import { Order } from "@/lib/api";

interface SellerPaneProps {
  selectedOrder?: Order | null;
}

export function SellerPane({ selectedOrder }: SellerPaneProps) {
  return (
    <section
      aria-label="Seller co-founder"
      className="flex flex-col h-full bg-background border rounded-lg overflow-hidden"
    >
      <div className="p-3 border-b bg-muted/20 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">Seller Operations</h2>
      </div>

      <div className="flex-1 p-3 overflow-y-auto">
        {selectedOrder ? (
          <div className="space-y-3">
            <div className="p-3 border rounded-md bg-muted/10 space-y-1">
              <div className="text-xs font-semibold uppercase text-muted-foreground">
                Active Order Focus
              </div>
              <div className="text-sm font-bold text-foreground">
                {selectedOrder.id} — {selectedOrder.sku}
              </div>
              <div className="text-xs text-muted-foreground">
                {selectedOrder.title}
              </div>
              <div className="text-xs font-medium text-primary mt-1">
                State: {selectedOrder.state}
              </div>
            </div>

            <div className="text-xs text-muted-foreground italic">
              Seller intervention and override controls become active upon Gate 1 risk score or Gate 2 return request.
            </div>
          </div>
        ) : (
          <div className="text-xs text-muted-foreground text-center py-6">
            Select an order from the Buyer pane to inspect seller actions.
          </div>
        )}
      </div>
    </section>
  );
}
