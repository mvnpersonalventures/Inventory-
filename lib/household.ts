import "server-only";

import { createClient as createServerClient } from "@/lib/supabase/server";

export type CurrentHousehold = { household_id: string; role: "owner" | "member"; name: string };

/**
 * Resolves the calling user's active household. v1: a user has exactly one
 * household; if they belong to multiple, the owner role is preferred.
 */
export async function getCurrentHousehold(): Promise<CurrentHousehold | null> {
  const supabase = await createServerClient();
  const { data: userRes } = await supabase.auth.getUser();
  if (!userRes.user) return null;

  const { data: member } = await supabase
    .from("household_members")
    .select("household_id, role")
    .eq("user_id", userRes.user.id)
    .order("role", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!member) return null;

  const { data: hh } = await supabase
    .from("households")
    .select("name")
    .eq("id", member.household_id)
    .maybeSingle();

  return {
    household_id: member.household_id,
    role: member.role,
    name: hh?.name ?? "Home",
  };
}

export async function requireHousehold(): Promise<CurrentHousehold> {
  const h = await getCurrentHousehold();
  if (!h) throw new Error("No household for user");
  return h;
}
