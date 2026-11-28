/**
 * Supabase client and realtime subscription helper for Pakka Order.
 * Uses anon key for read-only realtime feeds with fallback polling.
 */

import { createClient, RealtimeChannel } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null;

export function subscribeToEvents(
  onEvent: (event: unknown) => void,
): RealtimeChannel | null {
  if (!supabase) return null;

  return supabase
    .channel("public:order_events")
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "order_events" },
      (payload) => {
        onEvent(payload.new);
      },
    )
    .subscribe();
}

export function subscribeToLedger(
  onUpdate: () => void,
): RealtimeChannel | null {
  if (!supabase) return null;

  return supabase
    .channel("public:ledger")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "ledger" },
      () => {
        onUpdate();
      },
    )
    .subscribe();
}
