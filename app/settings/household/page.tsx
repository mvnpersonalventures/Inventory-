import { InviteForm } from "@/components/settings/InviteForm";
import { formatDate } from "@/lib/dates";
import { pageContext } from "@/lib/page";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata = { title: "Family" };

export default async function HouseholdSettings() {
  const { db, household } = await pageContext();
  const [{ data: members }, { data: invites }] = await Promise.all([
    db.from("household_members").select("user_id, role").eq("household_id", household.household_id).order("created_at"),
    // Row-level security returns invites to owners only.
    db.from("household_invites").select("id, email, expires_at").eq("household_id", household.household_id).is("accepted_at", null).order("created_at", { ascending: false }),
  ]);
  // Emails live in the auth schema. Look up only people RLS says share this home.
  const admin = createAdminClient();
  const people = await Promise.all((members ?? []).map(async (m) => ({
    ...m, email: (await admin.auth.admin.getUserById(m.user_id)).data.user?.email ?? "Member",
  })));
  return (
    <div className="space-y-6">
      <h1>Family</h1>
      <ul className="rows">
        {people.map((p) => <li key={p.user_id} className="row justify-between"><span className="truncate">{p.email}</span><span className="text-sm text-muted">{p.role === "owner" ? "Owner" : "Member"}</span></li>)}
      </ul>
      {household.role === "owner" && (
        <section className="space-y-3">
          <h2>Invite someone</h2>
          <InviteForm />
          {invites && invites.length > 0 && (
            <ul className="rows">{invites.map((i) => <li key={i.id} className="row justify-between text-muted"><span className="truncate">{i.email}</span><span className="text-sm">Expires {formatDate(i.expires_at)}</span></li>)}</ul>
          )}
        </section>
      )}
    </div>
  );
}
