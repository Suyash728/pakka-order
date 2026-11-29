import { Ban, PauseCircle, Smartphone, Stamp } from "lucide-react";
import type { Brief, Ledger, Tier } from "@/lib/api";
import { TIER_LABEL } from "@/lib/labels";
import { LedgerCounter } from "@/components/LedgerCounter";

export type ServerState = "checking" | "waking" | "up" | "down";

interface AppHeaderProps {
  ledger: Ledger;
  brief: Brief | null;
  tiers: Tier[] | null;
  serverState: ServerState;
}

const PILL_TONE = {
  good: { box: "border-leaf/30 bg-leaf-soft text-leaf", dot: "bg-leaf" },
  warn: { box: "border-turmeric/30 bg-turmeric-soft text-turmeric", dot: "bg-turmeric" },
  bad: { box: "border-madder/30 bg-madder-soft text-madder", dot: "bg-madder" },
} as const;

function ServerPill({ state, tiers }: { state: ServerState; tiers: Tier[] | null }) {
  if (state === "checking") return null;
  const live = (tiers ?? []).filter((t) => t !== "cache");
  let tone: keyof typeof PILL_TONE = "good";
  let text = "";
  if (state === "waking") {
    tone = "warn";
    text = "Waking server…";
  } else if (state === "down") {
    tone = "bad";
    text = "Server unreachable";
  } else if (live.length === 0) {
    tone = "warn";
    text = "Cached mode · models offline";
  } else {
    text = `Agent live · ${(tiers ?? []).map((x) => TIER_LABEL[x] ?? x).join(" → ")}`;
  }
  const t = PILL_TONE[tone];
  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${t.box}`}
    >
      <span className="relative flex h-2 w-2" aria-hidden>
        {tone !== "bad" && (
          <span
            className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 motion-reduce:animate-none ${t.dot}`}
          />
        )}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${t.dot}`} />
      </span>
      {text}
    </span>
  );
}

function Stat({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  icon: typeof Ban;
  tone: string;
}) {
  return (
    <div className="flex min-w-[112px] items-center gap-2.5 rounded-xl border bg-card px-3 py-2.5 shadow-[0_1px_2px_hsl(var(--foreground)/0.05)]">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tone}`}>
        <Icon aria-hidden className="h-[18px] w-[18px]" />
      </span>
      <div>
        <p className="font-display text-2xl font-extrabold leading-none tabular">{value}</p>
        <p className="mt-1 text-[11px] font-medium leading-none text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

export function AppHeader({ ledger, brief, tiers, serverState }: AppHeaderProps) {
  const t = brief?.totals;
  return (
    <header className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
      <div className="flex min-w-0 flex-1 items-center gap-3.5">
        <span
          aria-hidden
          className="flex h-12 w-12 shrink-0 -rotate-6 items-center justify-center rounded-xl border-[3px] border-double border-primary bg-card text-primary shadow-sm"
        >
          <Stamp className="h-6 w-6" strokeWidth={2.25} />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary md:text-[28px]">
              Pakka Order
            </h1>
            <ServerPill state={serverState} tiers={tiers} />
          </div>
          <p className="text-sm text-muted-foreground">
            Checks every risky order twice: before a COD order ships, and before a return pickup is
            booked.
          </p>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-stretch gap-2.5 xl:flex-nowrap">
        <LedgerCounter
          totalInr={ledger.total_inr}
          codInr={ledger.by_gate.cod}
          returnsInr={ledger.by_gate.returns}
        />
        <div className="grid grid-cols-3 gap-2.5">
          <Stat
            label="COD saved"
            value={(t?.cod_converted ?? 0) + (t?.cod_cancelled ?? 0)}
            icon={Smartphone}
            tone="bg-leaf-soft text-leaf"
          />
          <Stat
            label="Returns blocked"
            value={t?.returns_blocked ?? 0}
            icon={Ban}
            tone="bg-madder-soft text-madder"
          />
          <Stat
            label="On hold"
            value={t?.holds ?? 0}
            icon={PauseCircle}
            tone="bg-turmeric-soft text-turmeric"
          />
        </div>
      </div>
    </header>
  );
}
