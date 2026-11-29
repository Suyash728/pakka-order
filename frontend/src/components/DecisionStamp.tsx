import { Ban, CircleCheck, PauseCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export type StampKind = "approved" | "blocked" | "hold" | "paid" | "cancelled" | "cleared";

const STAMP: Record<StampKind, { text: string; cls: string; Icon: typeof Ban }> = {
  approved: { text: "Pakka · Approved", cls: "text-leaf", Icon: CircleCheck },
  paid: { text: "Pakka · Paid", cls: "text-leaf", Icon: CircleCheck },
  cleared: { text: "Cleared to ship", cls: "text-leaf", Icon: CircleCheck },
  blocked: { text: "Blocked", cls: "text-madder", Icon: Ban },
  cancelled: { text: "Cancelled", cls: "text-madder", Icon: Ban },
  hold: { text: "On hold", cls: "text-turmeric", Icon: PauseCircle },
};

export function DecisionStamp({ kind, className }: { kind: StampKind; className?: string }) {
  const s = STAMP[kind];
  return (
    <span className={cn("stamp stamp-in text-base", s.cls, className)}>
      <s.Icon aria-hidden className="h-5 w-5" strokeWidth={2.5} />
      {s.text}
    </span>
  );
}
