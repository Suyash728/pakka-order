"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCheck, IndianRupee, Loader2, PackageOpen, Store } from "lucide-react";
import type { Order, ReturnReason } from "@/lib/api";
import type { OrderFlow } from "@/lib/flow";
import { SAMPLE_PHOTOS } from "@/lib/flow";
import { formatINR, isReturnable, REASON_LABEL } from "@/lib/labels";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/StatusPill";
import { ChallengeCard } from "@/components/ChallengeCard";
import { UploadForm } from "@/components/UploadForm";
import { cn } from "@/lib/utils";

interface BuyerPaneProps {
  orders: Order[];
  selectedOrderId?: string;
  onSelectOrder?: (order: Order) => void;
  loading?: boolean;
  flow?: OrderFlow;
  busy?: string | null;
  error?: string | null;
  onPay?: (order: Order) => void;
  onRequestReturn?: (order: Order, reason: ReturnReason) => void;
  onSubmitEvidence?: (order: Order, whole: File, tag: File) => void;
}

const NO_FLOW: OrderFlow = {};

function formatPlaced(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

/** Message from the shop (left) */
function ShopBubble({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className="row-in flex items-end gap-2">
      <span
        aria-hidden
        className="mb-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-white"
      >
        <Store className="h-3.5 w-3.5" />
      </span>
      <div
        className={cn(
          "max-w-[88%] rounded-2xl rounded-bl-sm border bg-card px-3.5 py-2.5 shadow-sm",
          className,
        )}
      >
        <p className="mb-0.5 text-[11px] font-semibold text-primary">Rangrez Ethnic</p>
        {children}
      </div>
    </div>
  );
}

/** Message from the buyer (right) */
function BuyerBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="row-in flex justify-end">
      <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3.5 py-2.5 text-[14px] leading-5 text-primary-foreground shadow-sm">
        {children}
      </div>
    </div>
  );
}

function SystemNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="row-in mx-auto w-fit rounded-full bg-chat px-3 py-1 text-center text-[11px] font-medium text-muted-foreground">
      {children}
    </p>
  );
}

function ReturnComposer({
  order,
  onRequest,
  busy,
}: {
  order: Order;
  onRequest: (r: ReturnReason) => void;
  busy: boolean;
}) {
  const [reason, setReason] = useState<ReturnReason>("DEFECTIVE");
  return (
    <form
      aria-label="Request a return"
      className="row-in ml-auto w-full max-w-[85%] space-y-2 rounded-2xl rounded-br-sm border border-primary/25 bg-indigo-soft p-3"
      onSubmit={(e) => {
        e.preventDefault();
        onRequest(reason);
      }}
    >
      <p className="text-sm font-semibold">Want to return {order.title.split(",")[0]}?</p>
      <label
        htmlFor={`reason-${order.id}`}
        className="block text-xs font-medium text-muted-foreground"
      >
        Reason
      </label>
      <select
        id={`reason-${order.id}`}
        value={reason}
        onChange={(e) => setReason(e.target.value as ReturnReason)}
        className="h-9 w-full rounded-md border border-input bg-card px-2 text-sm"
      >
        {Object.entries(REASON_LABEL).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? (
          <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
        ) : (
          <PackageOpen aria-hidden className="h-4 w-4" />
        )}
        Request return
      </Button>
    </form>
  );
}

function ChatThread({
  order,
  flow,
  busy,
  onPay,
  onRequestReturn,
  onSubmitEvidence,
}: {
  order: Order;
  flow: OrderFlow;
  busy?: string | null;
  onPay?: BuyerPaneProps["onPay"];
  onRequestReturn?: BuyerPaneProps["onRequestReturn"];
  onSubmitEvidence?: BuyerPaneProps["onSubmitEvidence"];
}) {
  const [expiredNonce, setExpiredNonce] = useState<string | null>(null);
  const { nudge, paid, challenge, decision } = flow;
  const payable = nudge && !paid && (order.state === "HOLD_FOR_REVIEW" || order.state === "NEW");
  const payAmount = nudge ? Math.max(0, order.value_inr - nudge.discount_inr) : order.value_inr;
  const sample = SAMPLE_PHOTOS[order.id];
  const challengeExpired = !!challenge && expiredNonce === challenge.nonce;
  const showComposer = isReturnable(order.state) && !decision && (!challenge || challengeExpired);

  return (
    <div className="space-y-3">
      <SystemNote>
        Order {order.id} placed {formatPlaced(order.placed_at)}
      </SystemNote>
      <BuyerBubble>
        <span className="block font-semibold">{order.title}</span>
        <span className="tabular">
          {formatINR(order.value_inr)} · {order.payment === "COD" ? "Cash on delivery" : "Prepaid"}
        </span>
        <span className="mt-0.5 block text-[12px] opacity-80">
          Deliver to: {order.address}, {order.pincode}
        </span>
      </BuyerBubble>

      {nudge && (
        <ShopBubble>
          <p className="text-[15px] leading-6">{nudge.message_hinglish}</p>
          {payable && (
            <Button
              variant="pay"
              className="mt-2.5 w-full"
              onClick={() => onPay?.(order)}
              disabled={!!busy}
            >
              <IndianRupee aria-hidden className="h-4 w-4" />
              Pay {formatINR(payAmount)} by UPI ({formatINR(nudge.discount_inr)} off)
            </Button>
          )}
        </ShopBubble>
      )}

      {paid && (
        <>
          <BuyerBubble>
            <span className="inline-flex items-center gap-1.5">
              <CheckCheck aria-hidden className="h-4 w-4" />
              Paid {formatINR(payAmount)} via UPI
            </span>
          </BuyerBubble>
          <SystemNote>Converted to prepaid. Ships today.</SystemNote>
        </>
      )}

      {flow.returnReason && challenge && (
        <BuyerBubble>Return request: {REASON_LABEL[flow.returnReason]}</BuyerBubble>
      )}

      {challenge && (
        <ShopBubble className="w-full">
          <ChallengeCard
            key={challenge.nonce}
            challenge={challenge}
            onExpired={() => setExpiredNonce(challenge.nonce)}
          />
        </ShopBubble>
      )}

      {challenge && !decision && !challengeExpired && (
        <div className="row-in ml-auto w-full max-w-[92%] rounded-2xl rounded-br-sm border bg-card p-3 shadow-sm">
          <UploadForm
            key={challenge.nonce}
            gesture={challenge.gesture}
            target={challenge.target}
            busy={busy === "evidence"}
            disabled={!!busy && busy !== "evidence"}
            samples={sample ? { whole: sample.whole, tag: sample.tag(challenge.gesture) } : null}
            onSubmit={(w, t) => onSubmitEvidence?.(order, w, t)}
          />
        </div>
      )}

      {challengeExpired && !decision && (
        <SystemNote>Challenge expired. Request the return again for a new one.</SystemNote>
      )}

      {decision && (
        <>
          <BuyerBubble>Sent 2 photos</BuyerBubble>
          <ShopBubble>
            <p className="text-[15px] leading-6">
              {decision.decision === "APPROVE_REVERSE_PICKUP"
                ? "Shukriya! Aapka return approve ho gaya hai. Pickup kal tak book ho jayega."
                : decision.decision === "HOLD_FOR_SELLER"
                  ? "Dhanyavaad. Aapki photos seller check kar rahe hain, 24 ghante mein update milega."
                  : "Maaf kijiye, photos se item verify nahi ho paya. Seller aapse sampark karenge."}
            </p>
          </ShopBubble>
        </>
      )}

      {showComposer && onRequestReturn && (
        <ReturnComposer
          order={order}
          busy={busy === "challenge"}
          onRequest={(r) => onRequestReturn(order, r)}
        />
      )}
    </div>
  );
}

export function BuyerPane({
  orders,
  selectedOrderId,
  onSelectOrder,
  loading = false,
  flow = NO_FLOW,
  busy,
  error,
  onPay,
  onRequestReturn,
  onSubmitEvidence,
}: BuyerPaneProps) {
  const selected = orders.find((o) => o.id === selectedOrderId) ?? null;
  const chatRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = chatRef.current;
    if (el && typeof el.scrollTo === "function")
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [flow, selectedOrderId, busy, error]);

  return (
    <section
      aria-label="Buyer chat"
      className="flex min-h-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-[0_1px_3px_hsl(var(--foreground)/0.06),0_8px_24px_-16px_hsl(var(--primary)/0.25)]"
    >
      <header className="flex items-center justify-between gap-2 border-b px-4 py-3">
        <div>
          <h2 className="font-display text-base font-bold">Buyer chat</h2>
          <p className="text-xs text-muted-foreground">What the buyer sees on WhatsApp</p>
        </div>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground tabular">
          {orders.length} orders
        </span>
      </header>

      <nav
        aria-label="Orders"
        tabIndex={-1}
        className="max-h-44 shrink-0 overflow-y-auto border-b bg-background/60"
      >
        {loading && orders.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">Loading orders...</p>
        ) : orders.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            No orders loaded. Click a demo case above.
          </p>
        ) : (
          <ul>
            {orders.map((o) => {
              const isSelected = o.id === selectedOrderId;
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    aria-current={isSelected ? "true" : undefined}
                    onClick={() => onSelectOrder?.(o)}
                    className={cn(
                      "flex w-full items-center gap-3 border-l-[3px] px-3 py-2 text-left transition-colors hover:bg-accent focus-visible:bg-accent",
                      isSelected ? "border-l-primary bg-indigo-soft" : "border-l-transparent",
                    )}
                  >
                    <span className="w-16 shrink-0 text-xs font-bold tabular">{o.id}</span>
                    <span className="min-w-0 flex-1 truncate text-sm">{o.title}</span>
                    <span className="hidden shrink-0 text-xs text-muted-foreground tabular sm:inline">
                      {formatINR(o.value_inr)} {o.payment}
                    </span>
                    <StatusPill state={o.state} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      {selected && (
        <div className="flex shrink-0 items-center gap-3 border-b bg-card px-4 py-2">
          <span
            aria-hidden
            className="flex h-9 w-9 items-center justify-center rounded-full bg-primary font-display text-sm font-bold text-primary-foreground"
          >
            RE
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold leading-tight">Rangrez Ethnic</p>
            <p className="text-[11px] text-leaf">
              Business account · chatting with {selected.buyer_masked.split(",")[0]}
            </p>
          </div>
          <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground tabular">
            {selected.id}
          </span>
        </div>
      )}

      <div
        ref={chatRef}
        // Scrollable region must be keyboard-focusable (axe scrollable-region-focusable)
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        aria-label="Conversation"
        className="min-h-0 flex-1 overflow-y-auto bg-chat/50 px-3 py-4"
      >
        {selected ? (
          <ChatThread
            key={selected.id}
            order={selected}
            flow={flow}
            busy={busy}
            onPay={onPay}
            onRequestReturn={onRequestReturn}
            onSubmitEvidence={onSubmitEvidence}
          />
        ) : (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Pick an order to open the chat.
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-madder/30 bg-madder-soft px-3 py-2 text-sm text-madder"
          >
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
