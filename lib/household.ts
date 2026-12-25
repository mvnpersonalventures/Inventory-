import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export type CurrentHousehold = { household_id: string; role: "owner" | "member"; name: string };
export const HOME_COOKIE = "home";
export const MAX_HOMES = 5;

/** Every home the signed-in person belongs to, oldest first. */
export const listHomes = cache(async (): Promise<CurrentHousehold[]> => {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return [];
  const { data: mine, error } = await db.from("household_members").select("household_id, role").eq("user_id", user.id).order("created_at");
  // An empty list would send someone with a home back to setup.
  if (error) throw new Error("Couldn't load your home.");
  if (mine.length === 0) return [];
  const { data: names } = await db.from("households").select("id, name").in("id", mine.map((m) => m.household_id));
  return mine.map((m) => ({ ...m, name: names?.find((n) => n.id === m.household_id)?.name ?? "Home" }));
});

/** The home being looked at. The cookie only picks among homes they belong to. */
export async function getCurrentHousehold(): Promise<CurrentHousehold | null> {
  const homes = await listHomes();
  const chosen = (await cookies()).get(HOME_COOKIE)?.value;
  return homes.find((h) => h.household_id === chosen) ?? homes[0] ?? null;
}

export async function openHome(id: string) {
  (await cookies()).set(HOME_COOKIE, id, { path: "/", maxAge: 31_536_000, sameSite: "lax", httpOnly: true, secure: process.env.NEXT_PUBLIC_APP_URL?.startsWith("https") });
}
