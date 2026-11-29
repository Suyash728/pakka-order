"use client";

import { Loader2, MessageSquareText, RefreshCw, ScanSearch, ShieldQuestion } from "lucide-react";
import type { Brief, Order, OverrideDecision } from "@/lib/api";
import type { OrderFlow } from "@/lib/flow";
import { formatINR, isCodCheckable, isReturnable } from "@/lib/labels";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/StatusPill";
import { RiskCard } from "@/components/RiskCard";
import { VerdictCard } from "@/components/VerdictCard";
import { DecisionStamp } from "@/components/DecisionStamp";

interface SellerPaneProps {
  selectedOrder?: Order | null;
  flow?: OrderFlow;
  brief?: Brief | null;
  busy?: string | null;
  error?: string | null;
  onRunCodCheck?: (order: Order) => void;
  onOverride?: (order: Order, decision: OverrideDecision) => void;
  onRefreshBrief?: () => void;
}

const NO_FLOW: OrderFlow = {};
const FINAL_COD = ["CONVERTED_PREPAID", "AUTO_CANCEL", "SHIP_VERIFIED"];
const RETURN_DONE = ["RETURN_APPROVED", "RETURN_BLOCKED", "RETURN_HOLD"];

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <h3 className="mb-3 font-display text-sm font-bold">{title}</h3>
      {children}
    </div>
  );
}

function codStamp(state: string) {
  if (state === "CONVERTED_PREPAID") return <DecisionStamp kind="paid" />;
  if (state === "AUTO_CANCEL") return <DecisionStamp kind="cancelled" />;
  if (state === "SHIP_VERIFIED") return <DecisionStamp kind="cleared" />;
  return null;
}

export function SellerPane({
  selectedOrder,
  flow = NO_FLOW,
  brief,
  busy,
  error,
  onRunCodCheck,
  onOverride,
  onRefreshBrief,
}: SellerPaneProps) {
  const o = selectedOrder;
  const isCod = o?.payment === "COD" && !isReturnable(o.state) && !RETURN_DONE.includes(o.state);
  const isReturn =
    !!o && (isReturnable(o.state) || RETURN_DONE.includes(o.state) || !!flow.decision);

  return (
    <section
      aria-label="Seller co-founder"
      className="flex min-h-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-[0_1px_3px_hsl(var(--foreground)/0.06),0_8px_24px_-16px_hsl(var(--primary)/0.25)]"
    >
      <header className="flex items-center justify-between gap-2 border-b px-4 py-3">
        <div>
          <h2 className="font-display text-base font-bold">Seller co-founder</h2>
          <p className="text-xs text-muted-foreground">Checks, reasons and your final say</p>
        </div>
      </header>

      <div
        // Scrollable region must be keyboard-focusable (axe scrollable-region-focusable)
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        aria-label="Seller details"
        className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-background/60 p-3"
      >
        {o ? (
          <>
            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-muted-foreground tabular">
                    {o.id} · {o.sku}
                  </p>
                  <p className="font-display text-lg font-bold leading-snug">{o.title}</p>
                </div>
                <StatusPill state={o.state} />
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                <dt className="text-muted-foreground">Value</dt>
                <dd className="font-semibold tabular">
                  {formatINR(o.value_inr)} {o.payment}
                </dd>
                <dt className="text-muted-foreground">Buyer</dt>
                <dd className="truncate">{o.buyer_masked}</dd>
                <dt className="text-muted-foreground">Pincode</dt>
                <dd className="tabular">{o.pincode}</dd>
              </dl>
            </div>

            {isCod && (
              <Block title="COD Shield (before dispatch)">
                {flow.risk ? (
                  <div className="space-y-3">
                    {codStamp(o.state) && <div className="pb-1">{codStamp(o.state)}</div>}
                    <RiskCard risk={flow.risk} />
                  </div>
                ) : isCodCheckable(o) ? (
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">
                      Score this cash-on-delivery order before it ships.
                    </p>
                    <Button className="w-full" onClick={() => onRunCodCheck?.(o)} disabled={!!busy}>
                      {busy === "score" ? (
                        <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
                      ) : (
                        <ShieldQuestion aria-hidden className="h-4 w-4" />
                      )}
                      {busy === "score" ? "Checking order…" : "Run COD check"}
                    </Button>
                  </div>
                ) : (
                  (codStamp(o.state) ?? (
                    <p className="text-sm text-muted-foreground">No COD check needed.</p>
                  ))
                )}

                {!FINAL_COD.includes(o.state) && (flow.risk || o.state === "HOLD_FOR_REVIEW") && (
                  <div className="mt-3 border-t pt-3">
                    <p className="mb-2 text-xs font-semibold text-muted-foreground">
                      Your call overrides the agent
                    </p>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        className="flex-1"
                        onClick={() => onOverride?.(o, "SHIP")}
                        disabled={!!busy}
                      >
                        Ship anyway
                      </Button>
                      <Button
                        variant="danger"
                        className="flex-1"
                        onClick={() => onOverride?.(o, "CANCEL")}
                        disabled={!!busy}
                      >
                        Cancel order
                      </Button>
                    </div>
                  </div>
                )}
              </Block>
            )}

            {isReturn && (
              <Block title="Proof-of-Item (before pickup)">
                {flow.decision ? (
                  <VerdictCard result={flow.decision} />
                ) : busy === "evidence" ? (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
                    Auditing photos against the invoice tag…
                  </p>
                ) : flow.challenge ? (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <ScanSearch aria-hidden className="h-4 w-4" />
                    Live challenge sent. Waiting for the buyer&apos;s photos.
                  </p>
                ) : RETURN_DONE.includes(o.state) ? (
                  <div>
                    {o.state === "RETURN_APPROVED" && <DecisionStamp kind="approved" />}
                    {o.state === "RETURN_BLOCKED" && <DecisionStamp kind="blocked" />}
                    {o.state === "RETURN_HOLD" && <DecisionStamp kind="hold" />}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No pickup is booked until the buyer passes a live photo challenge.
                  </p>
                )}

                {(flow.decision || o.state === "RETURN_HOLD") && (
                  <div className="mt-3 border-t pt-3">
                    <p className="mb-2 text-xs font-semibold text-muted-foreground">
                      Your call overrides the agent
                    </p>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        className="flex-1"
                        onClick={() => onOverride?.(o, "APPROVE_RETURN")}
                        disabled={!!busy || o.state === "RETURN_APPROVED"}
                      >
                        Approve return
                      </Button>
                      <Button
                        variant="danger"
                        className="flex-1"
                        onClick={() => onOverride?.(o, "BLOCK_RETURN")}
                        disabled={!!busy || o.state === "RETURN_BLOCKED"}
                      >
                        Block return
                      </Button>
                    </div>
                  </div>
                )}
              </Block>
            )}

            {!isCod && !isReturn && (
              <p className="px-1 text-sm text-muted-foreground">
                Prepaid order. Nothing to check before dispatch.
              </p>
            )}
          </>
        ) : (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Select an order from the Buyer pane to inspect seller actions.
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-madder/30 bg-madder-soft px-3 py-2 text-sm text-madder"
          >
            {error}
          </p>
        )}

        <div className="rounded-xl border border-primary/20 bg-indigo-soft p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-primary">
              <MessageSquareText aria-hidden className="h-4 w-4" />
              Today&apos;s brief
            </h3>
            <Button
              variant="ghost"
              size="sm"
              onClick={onRefreshBrief}
              aria-label="Refresh today's brief"
            >
              <RefreshCw aria-hidden className="h-3.5 w-3.5" />
            </Button>
          </div>
          {brief ? (
            <>
              <p className="text-[15px] leading-6">{brief.text_hinglish}</p>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                {[
                  ["COD saved", brief.totals.cod_converted + brief.totals.cod_cancelled],
                  ["Returns blocked", brief.totals.returns_blocked],
                  ["On hold", brief.totals.holds],
                ].map(([label, n]) => (
                  <div key={label} className="flex flex-col-reverse rounded-lg bg-card px-2 py-1.5">
                    <dt className="text-[11px] text-muted-foreground">{label}</dt>
                    <dd className="font-display text-xl font-extrabold tabular">{n}</dd>
                  </div>
                ))}
              </dl>
              {brief.voice_url && (
                // eslint-disable-next-line jsx-a11y/media-has-caption
                <audio
                  controls
                  src={brief.voice_url}
                  className="mt-3 w-full"
                  aria-label="Listen to today's brief"
                />
              )}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              The brief appears once the day is loaded.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
