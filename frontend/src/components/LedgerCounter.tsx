"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { formatINR } from "@/lib/labels";

export { formatINR };

interface LedgerCounterProps {
  totalInr: number;
  codInr?: number;
  returnsInr?: number;
}

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReduced(cb: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia(REDUCED_QUERY);
  mq.addEventListener?.("change", cb);
  return () => mq.removeEventListener?.("change", cb);
}

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReduced,
    () =>
      typeof window !== "undefined" &&
      !!window.matchMedia &&
      window.matchMedia(REDUCED_QUERY).matches,
    () => false,
  );
}

/** Counts up to the new total so the ₹ jump is impossible to miss. */
function useCountUp(target: number, reduced: boolean) {
  const [shown, setShown] = useState(target);
  const fromRef = useRef(target);
  useEffect(() => {
    const from = fromRef.current;
    fromRef.current = target;
    if (reduced || from === target || typeof requestAnimationFrame === "undefined") {
      setShown(target);
      return;
    }
    const start = performance.now();
    const dur = 900;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(from + (target - from) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced]);
  return shown;
}

export function LedgerCounter({ totalInr, codInr = 0, returnsInr = 0 }: LedgerCounterProps) {
  const reduced = usePrefersReducedMotion();
  const shown = useCountUp(totalInr, reduced);
  const prevRef = useRef(totalInr);
  const [delta, setDelta] = useState<{ amount: number; key: number } | null>(null);

  useEffect(() => {
    const diff = totalInr - prevRef.current;
    prevRef.current = totalInr;
    if (diff > 0) setDelta({ amount: diff, key: Date.now() });
  }, [totalInr]);

  return (
    <div className="relative flex min-w-[230px] items-center gap-4 overflow-visible rounded-xl bg-primary px-4 py-2.5 text-primary-foreground shadow-[0_8px_24px_-12px_hsl(var(--primary)/0.7)]">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-xl bg-[radial-gradient(circle_at_85%_20%,hsl(0_0%_100%/0.14),transparent_55%)]"
      />
      <div className="relative min-w-0">
        <p className="text-xs font-medium text-primary-foreground/80">Margin protected today</p>
        <p
          className="font-display text-3xl font-extrabold leading-tight tabular md:text-[34px]"
          aria-hidden="true"
        >
          {formatINR(shown)}
        </p>
        <p role="status" aria-live="polite" className="sr-only">
          {formatINR(totalInr)} protected (estimated)
        </p>
        <p className="text-[11px] text-primary-foreground/80">
          COD {formatINR(codInr)} + returns {formatINR(returnsInr)}, estimated
        </p>
      </div>
      {delta && (
        <span
          key={delta.key}
          aria-hidden="true"
          className="saved-pop absolute -top-3 right-3 rounded-full border-2 border-card bg-leaf px-2.5 py-0.5 font-display text-sm font-bold text-white shadow-lg"
        >
          +{formatINR(delta.amount)}
        </span>
      )}
    </div>
  );
}
