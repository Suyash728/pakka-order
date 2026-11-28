"use client";

import React from "react";

interface LedgerCounterProps {
  totalInr: number;
  codInr?: number;
  returnsInr?: number;
}

export function formatINR(val: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(val);
}

export function LedgerCounter({
  totalInr,
  codInr = 0,
  returnsInr = 0,
}: LedgerCounterProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col p-3 bg-card border rounded-lg shadow-sm"
    >
      <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
        ₹ Net Margin Protected (estimated)
      </div>
      <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
        {formatINR(totalInr)}
      </div>
      <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
        <span>COD Shield: {formatINR(codInr)}</span>
        <span>·</span>
        <span>Returns Blocked: {formatINR(returnsInr)}</span>
      </div>
    </div>
  );
}
