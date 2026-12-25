import { FamilyBoard } from "@/components/settings/FamilyBoard";
import { pageContext } from "@/lib/page";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

export const metadata = { title: "Home and family" };

export default async function HouseholdSettings() {
  const { db, household } = await pageContext();
  const [me, members, invites] = await Promise.all([
    getUser(),
    db.from("household_members").select("user_id, role").eq("household_id", household.household_id).order("created_at"),
    // Row-level security returns invites to owners only.
    db.from("household_invites").select("id, email, expires_at").eq("household_id", household.household_id).is("accepted_at", null).order("created_at", { ascending: false }),
  ]);
  if (members.error) throw new Error("Couldn't load your family.");
  // Emails live in the auth schema. Look up only people RLS says share this home.
  const admin = createAdminClient();
  const people = await Promise.all(members.data.map(async (m) => ({
    ...m, email: (await admin.auth.admin.getUserById(m.user_id)).data.user?.email ?? "Member",
  })));
  return <FamilyBoard home={{ id: household.household_id, name: household.name, owner: household.role === "owner" }} me={me!.id} people={people} invites={invites.data ?? []} />;
}
