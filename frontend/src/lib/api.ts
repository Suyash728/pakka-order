/**
 * Typed API client for Pakka Order matching openapi.yaml.
 * Unwraps the { success, data, error } envelope and throws friendly Error messages on failure.
 */

export interface ApiError {
  code: string;
  message: string;
}

export interface Envelope<T> {
  success: boolean;
  data: T | null;
  error: ApiError | null;
}

export type OrderState =
  | "NEW"
  | "SHIP_VERIFIED"
  | "CONVERTED_PREPAID"
  | "HOLD_FOR_REVIEW"
  | "AUTO_CANCEL"
  | "DELIVERED"
  | "RETURN_REQUESTED"
  | "CHALLENGE_ISSUED"
  | "RETURN_APPROVED"
  | "RETURN_BLOCKED"
  | "RETURN_HOLD";

export type Tier = "groq" | "gemini" | "local" | "cache";
export type Band = "LOW" | "MEDIUM" | "HIGH";

export interface Order {
  id: string;
  sku: string;
  title: string;
  value_inr: number;
  payment: "COD" | "PREPAID";
  buyer_masked: string;
  address: string;
  pincode: string;
  placed_at: string;
  state: OrderState | string;
  risk_score?: number | null;
  risk_band?: string | null;
}

export interface OrderPage {
  items: Order[];
  next_cursor: string | null;
}

export interface TraceEvent {
  order_id: string;
  node: string;
  tool?: string | null;
  tier?: Tier | string | null;
  model?: string | null;
  status: "ok" | "retry" | "fallback" | "error" | "cached";
  ms: number;
  summary: string;
  created_at: string;
}

export interface Ledger {
  total_inr: number;
  by_gate: {
    cod: number;
    returns: number;
  };
}

export interface DemoLoadResult {
  order_ids: string[];
  focus_order_id: string;
}

export interface Signal {
  code: string;
  label: string;
  weight: number;
}

export interface RiskResult {
  order_id: string;
  band: Band;
  score: number;
  signals: Signal[];
  reasons: string[];
  state: OrderState;
  tier_used: Tier;
  ms: number;
}

export interface Nudge {
  message_hinglish: string;
  upi_link: string;
  discount_inr: number;
  voice_url?: string | null;
}

export interface StateChange {
  order_id: string;
  state: OrderState;
  saved_inr: number;
}

export type OverrideDecision = "SHIP" | "CANCEL" | "APPROVE_RETURN" | "BLOCK_RETURN";

export type ReturnReason = "DEFECTIVE" | "WRONG_SIZE" | "NOT_AS_DESCRIBED" | "CHANGED_MIND";

export interface Challenge {
  nonce: string;
  gesture: string;
  target: string;
  instruction_hinglish: string;
  expires_at: string;
}

export type FreshnessFlag =
  "NO_EXIF" | "OLDER_THAN_CHALLENGE" | "SOFTWARE_EDITED" | "LOW_RESOLUTION";

export interface Freshness {
  exif_present: boolean;
  captured_at?: string | null;
  flags: FreshnessFlag[];
}

export interface Verdict {
  tag_match: "MATCH" | "MISMATCH" | "MISSING" | "UNREADABLE";
  tag_text_read?: string | null;
  gesture_ok: boolean;
  wear_signs: string[];
  confidence: number;
  freshness?: Freshness | null;
}

export type ReturnDecisionType =
  "APPROVE_REVERSE_PICKUP" | "BLOCK_AND_ESCALATE" | "HOLD_FOR_SELLER";

export interface ReturnDecision {
  order_id: string;
  verdict: Verdict;
  decision: ReturnDecisionType;
  reasons: string[];
  saved_inr: number;
  tier_used: Tier;
  cached: boolean;
}

export interface Brief {
  text_hinglish: string;
  voice_url?: string | null;
  totals: {
    saved_inr: number;
    cod_converted: number;
    cod_cancelled: number;
    returns_blocked: number;
    returns_approved: number;
    holds: number;
  };
}

export class ApiRequestError extends Error {
  code: string;
  status: number;
  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = "ApiRequestError";
    this.code = code;
    this.status = status;
  }
}

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:8001";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  const isForm = typeof FormData !== "undefined" && options?.body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers: isForm
        ? options?.headers
        : { "Content-Type": "application/json", ...options?.headers },
    });
  } catch {
    throw new ApiRequestError(
      "Can't reach the Pakka Order server. Check that the backend is running.",
      "NETWORK",
      0,
    );
  }

  let body: Envelope<T> | null = null;
  try {
    body = (await res.json()) as Envelope<T>;
  } catch {
    body = null;
  }
  if (!body || !body.success) {
    const msg = body?.error?.message || `Request failed with status ${res.status}`;
    throw new ApiRequestError(msg, body?.error?.code || "UNKNOWN", res.status);
  }

  return body.data as T;
}

const post = <T>(path: string, payload?: unknown) =>
  request<T>(path, {
    method: "POST",
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });

export const api = {
  health: () => request<{ status: string; tiers_up: Tier[] }>("/health"),

  loadDemo: (caseName: string) => post<DemoLoadResult>("/api/demo/load", { case: caseName }),

  listOrders: (limit = 20, cursor?: string) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (cursor) params.set("cursor", cursor);
    return request<OrderPage>(`/api/orders?${params.toString()}`);
  },

  getOrderEvents: (orderId: string) => request<TraceEvent[]>(`/api/orders/${orderId}/events`),

  getLedger: () => request<Ledger>("/api/ledger"),

  scoreOrder: (orderId: string) => post<RiskResult>(`/api/orders/${orderId}/score`),

  nudgeOrder: (orderId: string) => post<Nudge>(`/api/orders/${orderId}/nudge`),

  payOrder: (orderId: string) => post<StateChange>(`/api/orders/${orderId}/pay`),

  overrideOrder: (orderId: string, decision: OverrideDecision, note?: string) =>
    post<StateChange>(`/api/orders/${orderId}/override`, note ? { decision, note } : { decision }),

  issueChallenge: (orderId: string, reason: ReturnReason, buyerNote?: string) =>
    post<Challenge>(
      `/api/returns/${orderId}/challenge`,
      buyerNote ? { reason, buyer_note: buyerNote } : { reason },
    ),

  submitEvidence: (orderId: string, nonce: string, whole: File, tag: File) => {
    const form = new FormData();
    form.append("nonce", nonce);
    form.append("whole", whole);
    form.append("tag", tag);
    return request<ReturnDecision>(`/api/returns/${orderId}/evidence`, {
      method: "POST",
      body: form,
    });
  },

  getBrief: () => request<Brief>("/api/brief"),
};
