import { AlertTriangle, ShieldCheck, ShieldAlert, Sparkles } from "lucide-react";
import type { RiskResult } from "@/lib/api";
import { TIER_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";

const BAND = {
  HIGH: {
    label: "High risk",
    cls: "text-madder bg-madder-soft border-madder/30",
    bar: "bg-madder",
    Icon: ShieldAlert,
  },
  MEDIUM: {
    label: "Medium risk",
    cls: "text-turmeric bg-turmeric-soft border-turmeric/30",
    bar: "bg-turmeric",
    Icon: AlertTriangle,
  },
  LOW: {
    label: "Low risk",
    cls: "text-leaf bg-leaf-soft border-leaf/30",
    bar: "bg-leaf",
    Icon: ShieldCheck,
  },
} as const;

export function RiskCard({ risk }: { risk: RiskResult }) {
  const b = BAND[risk.band] ?? BAND.LOW;
  return (
    <div className="space-y-3" data-testid="risk-card">
      <div className="flex items-center justify-between gap-3">
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm font-bold",
            b.cls,
          )}
        >
          <b.Icon aria-hidden className="h-4 w-4" />
          {b.label}
        </span>
        <p className="text-right">
          <span className="font-display text-3xl font-extrabold tabular">{risk.score}</span>
          <span className="text-sm text-muted-foreground">/100</span>
        </p>
      </div>

      <div>
        <div
          role="meter"
          aria-label="COD risk score"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={risk.score}
          aria-valuetext={`${risk.score} out of 100, ${b.label}`}
          className="relative h-2 overflow-hidden rounded-full bg-muted"
        >
          <div
            className={cn("h-full rounded-full", b.bar)}
            style={{ width: `${Math.min(100, risk.score)}%` }}
          />
          <span aria-hidden className="absolute inset-y-0 left-[35%] w-px bg-foreground/30" />
          <span aria-hidden className="absolute inset-y-0 left-[60%] w-px bg-foreground/30" />
        </div>
        <div aria-hidden className="relative mt-1 h-3 text-[10px] text-muted-foreground">
          <span className="absolute left-[35%] -translate-x-1/2">35</span>
          <span className="absolute left-[60%] -translate-x-1/2">60</span>
        </div>
      </div>

      <div>
        <h4 className="mb-1 text-xs font-semibold text-muted-foreground">Rule signals</h4>
        <ul className="space-y-1">
          {risk.signals.map((s) => (
            <li key={s.code} className="flex items-center justify-between gap-2 text-sm">
              <span>{s.label}</span>
              <span className="font-semibold tabular text-muted-foreground">+{s.weight}</span>
            </li>
          ))}
        </ul>
      </div>

      {risk.reasons.length > 0 && (
        <div className="rounded-lg bg-indigo-soft p-3">
          <h4 className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-primary">
            <Sparkles aria-hidden className="h-3.5 w-3.5" />
            Why, in plain words ({TIER_LABEL[risk.tier_used] ?? risk.tier_used})
          </h4>
          <ul className="list-disc space-y-1 pl-4 text-sm leading-5">
            {risk.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
