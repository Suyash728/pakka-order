import { Check, X } from "lucide-react";
import type { TraceEvent } from "@/lib/api";
import { cn } from "@/lib/utils";

export type Gate = "COD" | "RETURN";

const STEPS: Record<Gate, { node: string; label: string }[]> = {
  COD: [
    { node: "rule_signals", label: "Signals" },
    { node: "explain", label: "Explain" },
    { node: "decide", label: "Decide" },
    { node: "compose_nudge", label: "Nudge" },
    { node: "finalize", label: "Finalize" },
    { node: "seller_override", label: "Seller" },
  ],
  RETURN: [
    { node: "issue_challenge", label: "Challenge" },
    { node: "receive_photos", label: "Photos" },
    { node: "freshness_check", label: "Freshness" },
    { node: "vision_audit", label: "Vision" },
    { node: "decide", label: "Decide" },
    { node: "seller_override", label: "Seller" },
  ],
};

type StepState = "done" | "cached" | "warn" | "error" | "active" | "pending";

function stepState(node: string, events: TraceEvent[], extraDone: string[]): StepState {
  if (extraDone.includes(node)) return "done";
  const mine = events.filter((e) => e.node === node);
  if (mine.some((e) => e.status === "ok")) {
    return mine.some((e) => e.status === "fallback" || e.status === "retry") ? "warn" : "done";
  }
  if (mine.some((e) => e.status === "cached")) return "cached";
  if (mine.some((e) => e.status === "error")) return "error";
  if (mine.length) return "warn";
  return "pending";
}

const DOT: Record<StepState, string> = {
  done: "border-leaf bg-leaf text-white",
  cached: "border-primary bg-primary text-white",
  warn: "border-turmeric bg-turmeric text-white",
  error: "border-madder bg-madder text-white",
  active: "border-primary bg-card text-primary",
  pending: "border-border bg-card text-muted-foreground",
};

const WORD: Record<StepState, string> = {
  done: "done",
  cached: "served from cache",
  warn: "done after fallback",
  error: "failed",
  active: "running",
  pending: "not run",
};

export function PipelineStrip({
  gate,
  events,
  busy,
  extraDone = [],
}: {
  gate: Gate;
  events: TraceEvent[];
  busy?: boolean;
  extraDone?: string[];
}) {
  const steps = STEPS[gate];
  const states = steps.map((s) => stepState(s.node, events, extraDone));
  if (busy) {
    const next = states.findIndex((s, i) => s === "pending" && steps[i].node !== "seller_override");
    if (next !== -1) states[next] = "active";
  }

  return (
    <div className="border-b bg-background/50 px-4 py-3">
      <p className="mb-2 text-[11px] font-semibold text-muted-foreground">
        {gate === "COD" ? "Gate 1 · COD Shield pipeline" : "Gate 2 · Proof-of-Item pipeline"}
      </p>
      <ol className="flex items-start">
        {steps.map((s, i) => {
          const st = states[i];
          return (
            <li key={s.node} className="relative flex flex-1 flex-col items-center">
              {i > 0 && (
                <span
                  aria-hidden
                  className={cn(
                    "absolute right-1/2 top-[11px] h-0.5 w-full",
                    st === "pending" || st === "active" ? "bg-border" : "bg-leaf/50",
                  )}
                />
              )}
              <span
                className={cn(
                  "relative z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 text-[10px] font-bold transition-colors",
                  DOT[st],
                )}
              >
                {st === "active" ? (
                  <span className="h-2 w-2 animate-pulse rounded-full bg-primary motion-reduce:animate-none" />
                ) : st === "error" ? (
                  <X aria-hidden className="h-3 w-3" strokeWidth={3} />
                ) : st === "pending" ? (
                  <span aria-hidden>{i + 1}</span>
                ) : (
                  <Check aria-hidden className="h-3 w-3" strokeWidth={3} />
                )}
              </span>
              <span
                className={cn(
                  "mt-1 text-[11px] leading-tight",
                  st === "pending" ? "text-muted-foreground" : "font-semibold text-foreground",
                )}
              >
                {s.label}
                <span className="sr-only">: {WORD[st]}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
