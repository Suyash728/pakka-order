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
    <div className="relative flex items-center gap-4 rounded-xl border border-leaf/25 bg-card px-4 py-2.5 shadow-[0_1px_0_hsl(var(--leaf)/0.15)]">
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">Margin protected today</p>
        <p
          className="font-display text-3xl font-extrabold leading-tight text-leaf tabular md:text-4xl"
          aria-hidden="true"
        >
          {formatINR(shown)}
        </p>
        <p role="status" aria-live="polite" className="sr-only">
          {formatINR(totalInr)} protected (estimated)
        </p>
        <p className="text-[11px] text-muted-foreground">
          COD {formatINR(codInr)} + returns {formatINR(returnsInr)}, estimated
        </p>
      </div>
      {delta && (
        <span
          key={delta.key}
          aria-hidden="true"
          className="saved-pop absolute -top-3 right-3 rounded-full bg-leaf px-2.5 py-0.5 font-display text-sm font-bold text-white shadow"
        >
          +{formatINR(delta.amount)}
        </span>
      )}
    </div>
  );
}
