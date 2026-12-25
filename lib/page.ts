import "server-only";

import { redirect } from "next/navigation";
import { getCurrentHousehold } from "@/lib/household";
import { createClient } from "@/lib/supabase/server";
import { today } from "@/lib/today";

/** What every signed-in page needs. New users go to setup first. */
export async function pageContext() {
  const household = await getCurrentHousehold();
  if (!household) redirect("/onboarding");
  return { db: await createClient(), household, today: await today() };
}
