"use client";

import React from "react";
import { TraceEvent } from "@/lib/api";
import { Badge } from "@/components/ui/badge";

interface TracePanelProps {
  events: TraceEvent[];
}

export function TracePanel({ events }: TracePanelProps) {
  const latestEvent = events.length > 0 ? events[events.length - 1] : null;

  return (
    <section
      aria-label="Agent trace"
      className="flex flex-col h-full bg-background border rounded-lg overflow-hidden"
    >
      <div className="p-3 border-b bg-muted/20 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">Agent Trace</h2>
        <Badge variant="outline" className="text-xs">
          {events.length} Events
        </Badge>
      </div>

      {latestEvent && (
        <div aria-live="polite" className="sr-only">
          {latestEvent.node}: {latestEvent.summary} ({latestEvent.status})
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-2 font-mono text-xs">
        {events.length === 0 ? (
          <div className="text-xs text-muted-foreground text-center py-6 font-sans">
            Awaiting agent actions...
          </div>
        ) : (
          events.map((ev, idx) => {
            const statusColor =
              ev.status === "ok"
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                : ev.status === "cached"
                ? "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30"
                : ev.status === "fallback" || ev.status === "retry"
                ? "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30"
                : "bg-destructive/15 text-destructive border-destructive/30";

            return (
              <div
                key={`${ev.created_at}-${idx}`}
                className="p-2 border rounded bg-card/60 space-y-1"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-foreground">{ev.node}</span>
                  <div className="flex items-center gap-1.5">
                    {ev.tier && (
                      <span className="text-[10px] text-muted-foreground">
                        {ev.tier}
                      </span>
                    )}
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] border font-bold ${statusColor}`}
                    >
                      {ev.status}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {ev.ms}ms
                    </span>
                  </div>
                </div>
                <div className="text-[11px] text-muted-foreground break-words font-sans">
                  {ev.summary}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
