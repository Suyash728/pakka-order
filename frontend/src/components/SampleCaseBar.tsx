"use client";

import { cn } from "@/lib/utils";

interface SampleCaseBarProps {
  onSelectCase: (caseName: string) => void;
  activeCase?: string;
  loading?: boolean;
}

const CASES = [
  { id: "day", label: "Load sample day", desc: "30 orders, one festive day" },
  { id: "cod_high_risk", label: "COD high risk", desc: "PO-0101 · 1:47 am lehenga" },
  { id: "return_wardrobing", label: "Wardrobing return", desc: "PO-0402 · worn, tag cut" },
  { id: "return_replay", label: "Replay return", desc: "PO-0403 · old forwarded photo" },
  { id: "return_genuine", label: "Genuine return", desc: "PO-0404 · honest buyer" },
];

export function SampleCaseBar({
  onSelectCase,
  activeCase = "day",
  loading = false,
}: SampleCaseBarProps) {
  return (
    <nav aria-label="Sample case selector" className="-mx-1 overflow-x-auto px-1">
      <ul className="flex min-w-max gap-2">
        {CASES.map((c) => {
          const active = activeCase === c.id;
          return (
            <li key={c.id}>
              <button
                type="button"
                aria-pressed={active}
                disabled={loading}
                onClick={() => onSelectCase(c.id)}
                className={cn(
                  "flex flex-col items-start rounded-lg border px-3 py-1.5 text-left transition-colors disabled:opacity-60",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card hover:border-primary/50 hover:bg-indigo-soft",
                )}
              >
                <span className="text-sm font-semibold leading-5">{c.label}</span>
                <span
                  className={cn(
                    "text-[11px] leading-4",
                    active ? "text-primary-foreground/85" : "text-muted-foreground",
                  )}
                >
                  {c.desc}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
