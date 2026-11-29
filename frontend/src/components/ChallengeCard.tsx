"use client";

import { useEffect, useState } from "react";
import { Timer } from "lucide-react";
import type { Challenge } from "@/lib/api";
import { GESTURE_EMOJI, GESTURE_LABEL, TARGET_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";

function useSecondsLeft(expiresAt: string) {
  const calc = () => Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
  const [left, setLeft] = useState(calc);
  useEffect(() => {
    const id = setInterval(() => setLeft(calc()), 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expiresAt]);
  return left;
}

export function ChallengeCard({
  challenge,
  onExpired,
}: {
  challenge: Challenge;
  onExpired?: () => void;
}) {
  const left = useSecondsLeft(challenge.expires_at);
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  const expired = left === 0;

  // Announce only at the 5-minute and 1-minute marks, never every second.
  let announcement = "";
  if (expired) announcement = "The challenge has expired.";
  else if (left <= 60) announcement = "1 minute left to upload.";
  else if (left <= 300) announcement = "5 minutes left to upload.";

  useEffect(() => {
    if (expired) onExpired?.();
  }, [expired, onExpired]);

  return (
    <div className="space-y-2" data-testid="challenge-card">
      <p className="text-[15px] leading-6">{challenge.instruction_hinglish}</p>
      <div className="flex items-center gap-3 rounded-lg border border-primary/20 bg-card p-2.5">
        <span aria-hidden className="text-3xl leading-none">
          {GESTURE_EMOJI[challenge.gesture] ?? "✋"}
        </span>
        <p className="min-w-0 flex-1 text-sm">
          Show <strong>{GESTURE_LABEL[challenge.gesture] ?? challenge.gesture}</strong> next to the{" "}
          <strong>{TARGET_LABEL[challenge.target] ?? challenge.target}</strong>
        </p>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-md px-2 py-1 font-display text-sm font-bold tabular",
            expired
              ? "bg-madder-soft text-madder"
              : left <= 60
                ? "bg-turmeric-soft text-turmeric"
                : "bg-indigo-soft text-primary",
          )}
        >
          <Timer aria-hidden className="h-3.5 w-3.5" />
          <span aria-hidden>{expired ? "Expired" : `${mm}:${ss}`}</span>
          <span className="sr-only">
            {expired ? "Expired" : `${Math.ceil(left / 60)} minutes left`}
          </span>
        </span>
      </div>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
