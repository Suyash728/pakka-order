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
  state: string;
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
  tier?: string | null;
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

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:8001";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });

  const body: Envelope<T> = await res.json();
  if (!body.success) {
    const msg = body.error?.message || `Request failed with status ${res.status}`;
    const err = new Error(msg);
    (err as unknown as { code?: string }).code = body.error?.code || "UNKNOWN";
    throw err;
  }

  return body.data as T;
}

export const api = {
  health: () => request<{ status: string; tiers_up: string[] }>("/health"),

  loadDemo: (caseName: string) =>
    request<DemoLoadResult>("/api/demo/load", {
      method: "POST",
      body: JSON.stringify({ case: caseName }),
    }),

  listOrders: (limit = 20, cursor?: string) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (cursor) params.set("cursor", cursor);
    return request<OrderPage>(`/api/orders?${params.toString()}`);
  },

  getOrderEvents: (orderId: string) =>
    request<TraceEvent[]>(`/api/orders/${orderId}/events`),

  getLedger: () => request<Ledger>("/api/ledger"),
};
