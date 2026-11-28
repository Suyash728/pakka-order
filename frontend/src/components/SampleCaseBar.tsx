"use client";

import React from "react";
import { Button } from "@/components/ui/button";

interface SampleCaseBarProps {
  onSelectCase: (caseName: string) => void;
  activeCase?: string;
  loading?: boolean;
}

const CASES = [
  { id: "day", label: "Load sample day", desc: "30 seeded orders" },
  { id: "cod_high_risk", label: "COD high risk", desc: "PO-0101" },
  { id: "return_wardrobing", label: "Wardrobing return", desc: "PO-0402" },
  { id: "return_replay", label: "Replay return", desc: "PO-0403" },
  { id: "return_genuine", label: "Genuine return", desc: "PO-0404" },
];

export function SampleCaseBar({
  onSelectCase,
  activeCase = "day",
  loading = false,
}: SampleCaseBarProps) {
  return (
    <nav
      aria-label="Sample case selector"
      className="flex flex-wrap items-center gap-2 p-3 bg-muted/40 border-b rounded-md"
    >
      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mr-1">
        Demo Cases:
      </span>
      {CASES.map((c) => (
        <Button
          key={c.id}
          variant={activeCase === c.id ? "default" : "outline"}
          size="sm"
          disabled={loading}
          onClick={() => onSelectCase(c.id)}
          className="text-xs font-medium"
        >
          {c.label}
        </Button>
      ))}
    </nav>
  );
}
