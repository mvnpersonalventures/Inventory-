import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { serverEnv } from "@/lib/env.server";
import type { Database } from "@/lib/supabase/types";

/**
 * Service-role client. BYPASSES RLS. Only use in trusted server code:
 *   - audit log + usage_ledger writes
 *   - signed URL minting for vision pipeline
 *   - invite-accept where the invitee isn't yet a member
 *
 * NEVER import this from a client component or expose to the browser.
 */
export function createAdminClient() {
  const env = serverEnv();
  return createSupabaseClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
