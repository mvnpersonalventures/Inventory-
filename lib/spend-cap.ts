import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env.server";

/**
 * Returns true if the household has not yet hit its monthly Anthropic spend cap.
 * The cap is enforced in code (not the DB) so an admin override is just an env change.
 */
export async function checkSpendCap(householdId: string): Promise<{ ok: boolean; spent: number; cap: number }> {
  const cap = serverEnv().MONTHLY_SPEND_CAP_USD;
  const supabase = createAdminClient();
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);

  const { data, error } = await supabase
    .from("usage_ledger")
    .select("cost_usd")
    .eq("household_id", householdId)
    .gte("created_at", start.toISOString());
  if (error) {
    // Fail-closed if we can't read the ledger.
    return { ok: false, spent: 0, cap };
  }
  const spent = (data ?? []).reduce((sum, r) => sum + Number(r.cost_usd ?? 0), 0);
  return { ok: spent < cap, spent, cap };
}
