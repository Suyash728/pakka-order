"use client";

import { useEffect, useRef } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  RefreshCcw,
  ShieldAlert,
  type LucideIcon,
} from "lucide-react";
import type { TraceEvent } from "@/lib/api";
import { NODE_LABEL, TIER_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { PipelineStrip, type Gate } from "@/components/PipelineStrip";

interface TracePanelProps {
  events: TraceEvent[];
  orderId?: string | null;
  busy?: string | null;
  gate?: Gate | null;
  extraDone?: string[];
}

const STATUS: Record<TraceEvent["status"], { label: string; cls: string; Icon: LucideIcon }> = {
  ok: { label: "ok", cls: "text-leaf bg-leaf-soft border-leaf/30", Icon: CheckCircle2 },
  cached: { label: "cached", cls: "text-primary bg-indigo-soft border-primary/25", Icon: Database },
  retry: {
    label: "retry",
    cls: "text-turmeric bg-turmeric-soft border-turmeric/30",
    Icon: RefreshCcw,
  },
  fallback: {
    label: "fallback",
    cls: "text-turmeric bg-turmeric-soft border-turmeric/30",
    Icon: AlertTriangle,
  },
  error: { label: "error", cls: "text-madder bg-madder-soft border-madder/30", Icon: ShieldAlert },
};

/** Nodes decided by rules, not models: never show a model tier on them. */
const RULE_NODES = new Set([
  "decide",
  "finalize",
  "rule_signals",
  "issue_challenge",
  "seller_override",
  "freshness_check",
  "receive_photos",
  "load_order",
]);

function formatMs(ms: number) {
  if (!ms) return null;
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`;
}

function formatTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function TracePanel({ events, orderId, busy, gate, extraDone }: TracePanelProps) {
  const latestEvent = events.length > 0 ? events[events.length - 1] : null;
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el && typeof el.scrollTo === "function") el.scrollTo({ top: el.scrollHeight });
  }, [events.length]);

  return (
    <section
      aria-label="Agent trace"
      className="flex min-h-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-[0_1px_3px_hsl(var(--foreground)/0.06),0_8px_24px_-16px_hsl(var(--primary)/0.25)]"
    >
      <header className="flex items-center justify-between gap-2 border-b px-4 py-3">
        <div>
          <h2 className="font-display text-base font-bold">Agent trace</h2>
          <p className="text-xs text-muted-foreground">
            {orderId ? `Every step for ${orderId}, as it runs` : "Pick an order to see each step"}
          </p>
        </div>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground tabular">
          {events.length} {events.length === 1 ? "step" : "steps"}
        </span>
      </header>

      {gate && <PipelineStrip gate={gate} events={events} busy={!!busy} extraDone={extraDone} />}

      <div aria-live="polite" className="sr-only">
        {latestEvent
          ? `${NODE_LABEL[latestEvent.node] ?? latestEvent.node}: ${latestEvent.summary} (${latestEvent.status})`
          : ""}
      </div>

      <ol
        ref={listRef}
        // Scrollable region must be keyboard-focusable (axe scrollable-region-focusable)
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        aria-label="Trace steps"
        className="min-h-0 flex-1 space-y-0 overflow-y-auto px-4 py-3"
      >
        {events.length === 0 && !busy ? (
          <li className="py-10 text-center text-sm text-muted-foreground">
            Awaiting agent actions...
          </li>
        ) : (
          events.map((ev, idx) => {
            const s = STATUS[ev.status] ?? STATUS.ok;
            const ms = formatMs(ev.ms);
            const isRule = RULE_NODES.has(ev.node) && ev.status !== "cached";
            const showModel = !isRule && !!ev.model && !(ev.summary ?? "").includes(ev.model);
            const showTier =
              !isRule && !!ev.tier && !showModel
                ? !(ev.summary ?? "").toLowerCase().includes(String(ev.tier))
                : showModel;
            const last = idx === events.length - 1;
            return (
              <li key={`${ev.created_at}-${idx}`} className="row-in relative flex gap-3 pb-3">
                {!last && (
                  <span aria-hidden className="absolute left-[11px] top-6 h-full w-px bg-border" />
                )}
                <span
                  className={cn(
                    "relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border",
                    s.cls,
                  )}
                >
                  <s.Icon aria-hidden className="h-3.5 w-3.5" strokeWidth={2.5} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="text-sm font-semibold">{NODE_LABEL[ev.node] ?? ev.node}</span>
                    <code className="text-[11px] text-muted-foreground">{ev.node}</code>
                    <span
                      className={cn("rounded border px-1.5 text-[10px] font-bold leading-4", s.cls)}
                    >
                      {s.label}
                    </span>
                  </div>
                  {ev.summary && (
                    <p className="mt-0.5 break-words text-xs leading-5 text-foreground/80">
                      {ev.summary}
                    </p>
                  )}
                  <p className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-muted-foreground tabular">
                    {isRule && <span>rules</span>}
                    {showTier && ev.tier && <span>{TIER_LABEL[ev.tier] ?? ev.tier}</span>}
                    {showModel && <span>{ev.model}</span>}
                    {ms && <span>{ms}</span>}
                    <span>{formatTime(ev.created_at)}</span>
                  </p>
                </div>
              </li>
            );
          })
        )}
        {busy && (
          <li className="flex items-center gap-3 pb-2 text-sm text-muted-foreground">
            <span
              aria-hidden
              className="flex h-6 w-6 items-center justify-center rounded-full border border-primary/30"
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-primary motion-reduce:animate-none" />
            </span>
            {busy}
          </li>
        )}
      </ol>
    </section>
  );
}
