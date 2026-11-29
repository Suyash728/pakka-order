import { Check, CircleAlert, Database, X } from "lucide-react";
import type { ReturnDecision } from "@/lib/api";
import { FRESHNESS_LABEL, TIER_LABEL } from "@/lib/labels";
import { DecisionStamp, type StampKind } from "@/components/DecisionStamp";
import { cn } from "@/lib/utils";

const DECISION: Record<ReturnDecision["decision"], { stamp: StampKind; text: string }> = {
  BLOCK_AND_ESCALATE: { stamp: "blocked", text: "Return blocked before pickup" },
  HOLD_FOR_SELLER: { stamp: "hold", text: "Held for your review" },
  APPROVE_REVERSE_PICKUP: { stamp: "approved", text: "Reverse pickup approved" },
};

type RowState = "pass" | "fail" | "warn";

function CheckRow({ label, state, detail }: { label: string; state: RowState; detail: string }) {
  const map = {
    pass: { Icon: Check, cls: "text-leaf bg-leaf-soft", word: "Pass" },
    fail: { Icon: X, cls: "text-madder bg-madder-soft", word: "Fail" },
    warn: { Icon: CircleAlert, cls: "text-turmeric bg-turmeric-soft", word: "Check" },
  }[state];
  return (
    <li className="flex items-start gap-3 py-2">
      <span
        className={cn(
          "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
          map.cls,
        )}
      >
        <map.Icon aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">
          {label} <span className="sr-only">: {map.word}</span>
        </p>
        <p className="text-xs leading-5 text-muted-foreground">{detail}</p>
      </div>
    </li>
  );
}

export function VerdictCard({ result }: { result: ReturnDecision }) {
  const d = DECISION[result.decision];
  const v = result.verdict;
  const flags = v.freshness?.flags ?? [];

  const tagState: RowState =
    v.tag_match === "MATCH" ? "pass" : v.tag_match === "UNREADABLE" ? "warn" : "fail";
  const tagDetail =
    v.tag_match === "MATCH"
      ? `Tag reads ${v.tag_text_read ?? "the invoice ID"}, matches the dispatched invoice`
      : v.tag_match === "MISSING"
        ? "Tag area visible but no tag attached"
        : v.tag_match === "MISMATCH"
          ? `Tag reads ${v.tag_text_read ?? "a different ID"}, not the dispatched invoice`
          : "Tag present but could not be read";

  return (
    <div className="space-y-3" data-testid="verdict-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <DecisionStamp kind={d.stamp} />
        <div className="flex items-center gap-1.5">
          {result.cached && (
            <span className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-indigo-soft px-2 py-0.5 text-[11px] font-semibold text-primary">
              <Database aria-hidden className="h-3 w-3" />
              cached
            </span>
          )}
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
            {TIER_LABEL[result.tier_used] ?? result.tier_used}
          </span>
        </div>
      </div>
      <p className="text-sm font-semibold">{d.text}</p>

      <ul className="divide-y">
        <CheckRow label="Tag matches invoice" state={tagState} detail={tagDetail} />
        <CheckRow
          label="Live gesture"
          state={v.gesture_ok ? "pass" : "fail"}
          detail={
            v.gesture_ok
              ? "Requested gesture is next to the tag"
              : "Requested gesture not found in the photo"
          }
        />
        <CheckRow
          label="Photo freshness"
          state={flags.length === 0 ? "pass" : "warn"}
          detail={
            flags.length === 0
              ? "Camera data looks fresh"
              : flags.map((f) => FRESHNESS_LABEL[f] ?? f).join("; ")
          }
        />
        <CheckRow
          label="Wear signs"
          state={v.wear_signs.length === 0 ? "pass" : "warn"}
          detail={v.wear_signs.length === 0 ? "None visible" : v.wear_signs.join(", ")}
        />
        <CheckRow
          label="Model confidence"
          state={v.confidence >= 0.6 ? "pass" : "warn"}
          detail={`${Math.round(v.confidence * 100)}%${v.confidence < 0.6 ? ", below the 60% safe line" : ""}`}
        />
      </ul>

      {result.reasons.length > 0 && (
        <div className="rounded-lg bg-muted/70 p-3">
          <h4 className="mb-1 text-xs font-semibold text-muted-foreground">Rule that decided</h4>
          <ul className="list-disc space-y-1 pl-4 text-sm leading-5">
            {result.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
