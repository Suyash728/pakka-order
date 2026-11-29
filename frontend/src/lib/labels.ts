/** Plain-language labels for backend codes. One place, so the UI vocabulary stays consistent. */

export function formatINR(val: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(val);
}

export const STATE_LABEL: Record<string, string> = {
  NEW: "New",
  SHIP_VERIFIED: "Cleared to ship",
  CONVERTED_PREPAID: "Paid by UPI",
  HOLD_FOR_REVIEW: "Awaiting buyer",
  AUTO_CANCEL: "Cancelled",
  DELIVERED: "Delivered",
  RETURN_REQUESTED: "Return requested",
  CHALLENGE_ISSUED: "Proof requested",
  RETURN_APPROVED: "Return approved",
  RETURN_BLOCKED: "Return blocked",
  RETURN_HOLD: "Return on hold",
};

export type Tone = "neutral" | "good" | "bad" | "warn" | "info";

export const STATE_TONE: Record<string, Tone> = {
  NEW: "info",
  SHIP_VERIFIED: "good",
  CONVERTED_PREPAID: "good",
  HOLD_FOR_REVIEW: "warn",
  AUTO_CANCEL: "bad",
  DELIVERED: "neutral",
  RETURN_REQUESTED: "warn",
  CHALLENGE_ISSUED: "warn",
  RETURN_APPROVED: "good",
  RETURN_BLOCKED: "bad",
  RETURN_HOLD: "warn",
};

export const TONE_CLASS: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground border-border",
  good: "bg-leaf-soft text-leaf border-leaf/30",
  bad: "bg-madder-soft text-madder border-madder/30",
  warn: "bg-turmeric-soft text-turmeric border-turmeric/30",
  info: "bg-indigo-soft text-primary border-primary/25",
};

export const NODE_LABEL: Record<string, string> = {
  load_order: "Load order",
  rule_signals: "Risk signals",
  explain: "Explain risk",
  decide: "Decide",
  compose_nudge: "Buyer nudge",
  finalize: "Finalize",
  issue_challenge: "Live challenge",
  receive_photos: "Receive photos",
  freshness_check: "Photo freshness",
  vision_audit: "Vision audit",
  seller_override: "Seller override",
  brief: "Seller brief",
};

export const GESTURE_LABEL: Record<string, string> = {
  TWO_FINGERS: "two fingers (V sign)",
  THREE_FINGERS: "three fingers",
  THUMBS_UP: "a thumbs up",
  OPEN_PALM: "an open palm",
  OK_SIGN: "an OK sign",
};

export const GESTURE_EMOJI: Record<string, string> = {
  TWO_FINGERS: "✌️",
  THREE_FINGERS: "3️⃣",
  THUMBS_UP: "👍",
  OPEN_PALM: "✋",
  OK_SIGN: "👌",
};

export const TARGET_LABEL: Record<string, string> = {
  BRAND_TAG: "brand tag",
  MRP_TAG: "MRP tag",
  SIZE_LABEL: "size label",
  INVOICE_SLIP: "delivery slip",
};

export const REASON_LABEL: Record<string, string> = {
  DEFECTIVE: "Item is defective",
  WRONG_SIZE: "Wrong size",
  NOT_AS_DESCRIBED: "Not as described",
  CHANGED_MIND: "Changed my mind",
};

export const FRESHNESS_LABEL: Record<string, string> = {
  NO_EXIF: "No camera data in photo",
  OLDER_THAN_CHALLENGE: "Photo taken before the challenge was issued",
  SOFTWARE_EDITED: "Photo passed through an editing app",
  LOW_RESOLUTION: "Low resolution (under 640 px)",
};

export const TIER_LABEL: Record<string, string> = {
  groq: "Groq",
  gemini: "Gemini",
  local: "Local GPU",
  cache: "Cache",
};

export function isReturnable(state: string): boolean {
  return state === "DELIVERED" || state === "RETURN_REQUESTED" || state === "CHALLENGE_ISSUED";
}

export function isCodCheckable(order: { payment: string; state: string }): boolean {
  return order.payment === "COD" && order.state === "NEW";
}
