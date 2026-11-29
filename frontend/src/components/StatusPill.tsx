import { STATE_LABEL, STATE_TONE, TONE_CLASS, type Tone } from "@/lib/labels";
import { cn } from "@/lib/utils";

interface StatusPillProps {
  state?: string;
  tone?: Tone;
  children?: React.ReactNode;
  className?: string;
}

export function StatusPill({ state, tone, children, className }: StatusPillProps) {
  const t: Tone = tone ?? (state ? (STATE_TONE[state] ?? "neutral") : "neutral");
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-4",
        TONE_CLASS[t],
        className,
      )}
    >
      {children ?? (state ? (STATE_LABEL[state] ?? state) : null)}
    </span>
  );
}
