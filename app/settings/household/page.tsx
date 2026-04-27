import { createClient } from "@/lib/supabase/server";
import { HouseholdMembers } from "@/components/settings/HouseholdMembers";
import { InviteForm } from "@/components/settings/InviteForm";

export const dynamic = "force-dynamic";

export default async function HouseholdSettings() {
  const supabase = await createClient();
  const { data: members } = await supabase
    .from("household_members")
    .select("user_id, role, created_at")
    .order("created_at");
  const { data: invites } = await supabase
    .from("household_invites")
    .select("id, email, created_at, expires_at, accepted_at")
    .is("accepted_at", null)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Household</h1>
      <section className="card space-y-3">
        <h2 className="font-semibold">Members</h2>
        <HouseholdMembers members={members ?? []} />
      </section>
      <section className="card space-y-3">
        <h2 className="font-semibold">Invite a member</h2>
        <InviteForm />
        {invites && invites.length > 0 && (
          <ul className="space-y-1 text-sm">
            {invites.map((i) => (
              <li key={i.id} className="flex justify-between text-muted">
                <span>{i.email}</span>
                <span>expires {new Date(i.expires_at).toLocaleDateString()}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
