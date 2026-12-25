import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env.server";
import { estimateCostUsd, type TokenUsage } from "@/lib/pricing";

/**
 * Checked before every model call. Both limits read the usage ledger, so they
 * hold across serverless instances with no extra service. Fails closed: if the
 * ledger can't be read, no money is spent.
 */
export async function aiBlockedReason(householdId: string, userId: string): Promise<{ status: number; error: string } | null> {
  const env = serverEnv();
  if (!env.ANTHROPIC_API_KEY) return { status: 503, error: "AI features aren't set up yet. Add ANTHROPIC_API_KEY to the server." };
  const { data, error } = await createAdminClient()
    .rpc("ai_usage", { p_household: householdId, p_user: userId })
    .single();
  if (error || !data) {
    console.error("ai_usage failed", error?.message);
    return { status: 503, error: "Couldn't check your AI budget. Try again in a minute." };
  }
  if (Number(data.month_cost) >= env.MONTHLY_SPEND_CAP_USD)
    return { status: 402, error: `This month's AI budget of $${env.MONTHLY_SPEND_CAP_USD} is used up. It resets on the 1st.` };
  if (Number(data.user_calls_last_hour) >= env.AI_CALLS_PER_HOUR)
    return { status: 429, error: "That's a lot of AI requests this hour. Try again a little later." };
  return null;
}

export async function recordUsage(
  who: { householdId: string; userId: string; scanId?: string },
  model: string,
  usage: TokenUsage,
): Promise<number> {
  const cost = estimateCostUsd(model, usage);
  const { error } = await createAdminClient().from("usage_ledger").insert({
    household_id: who.householdId,
    user_id: who.userId,
    scan_id: who.scanId ?? null,
    model,
    prompt_tokens: usage.input_tokens + (usage.cache_creation_input_tokens ?? 0),
    completion_tokens: usage.output_tokens,
    cache_read_tokens: usage.cache_read_input_tokens ?? 0,
    cost_usd: cost,
  });
  // An unrecorded call would quietly weaken the cap, so stop instead.
  if (error) throw new Error(`usage ledger write failed: ${error.message}`);
  return cost;
}
