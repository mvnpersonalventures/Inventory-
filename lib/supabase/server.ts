import "server-only";

import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { serverEnv } from "@/lib/env.server";
import type { Database } from "@/lib/supabase/types";

/**
 * Authenticated Supabase client tied to the user's session cookies.
 * RLS applies — this is what server routes should use for normal user actions.
 */
export async function createClient() {
  const env = serverEnv();
  const cookieStore = await cookies();
  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(toSet: { name: string; value: string; options?: Parameters<typeof cookieStore.set>[2] }[]) {
          try {
            for (const c of toSet) cookieStore.set(c.name, c.value, c.options);
          } catch {
            // setAll is called from Server Components where mutation isn't allowed — safe to ignore.
          }
        },
      },
    },
  );
}

/**
 * Returns the verified user from Supabase Auth, or null.
 * NEVER trust `getSession()` alone for authorization — JWT is re-checked here.
 */
export async function getUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
}
