"use client";

import { cn } from "@/lib/utils";

interface SampleCaseBarProps {
  onSelectCase: (caseName: string) => void;
  activeCase?: string;
  loading?: boolean;
}

const CASES = [
  { id: "day", label: "Load sample day", desc: "30 orders" },
  { id: "cod_high_risk", label: "COD high risk", desc: "PO-0101 · 1:47 am" },
  { id: "return_wardrobing", label: "Wardrobing return", desc: "PO-0402 · tag cut" },
  { id: "return_replay", label: "Replay return", desc: "PO-0403 · old photo" },
  { id: "return_genuine", label: "Genuine return", desc: "PO-0404 · honest" },
];

export function SampleCaseBar({
  onSelectCase,
  activeCase = "day",
  loading = false,
}: SampleCaseBarProps) {
  return (
    <nav
      aria-label="Sample case selector"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border bg-card/70 px-3 py-2 backdrop-blur"
    >
      <span className="hidden shrink-0 text-xs font-semibold text-muted-foreground md:inline">
        Demo script
      </span>
      <ol className="flex flex-wrap items-center gap-1.5">
        {CASES.map((c, i) => {
          const active = activeCase === c.id;
          return (
            <li key={c.id} className="flex items-center gap-1.5">
              {i > 0 && <span aria-hidden className="h-px w-3 bg-border" />}
              <button
                type="button"
                aria-pressed={active}
                disabled={loading}
                onClick={() => onSelectCase(c.id)}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-left transition-colors disabled:opacity-60",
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
      </ol>
    </nav>
  );
}
