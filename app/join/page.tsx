import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function JoinPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  if (!token || !/^[a-f0-9]{60,80}$/i.test(token)) {
    return (
      <div className="card">
        <h1 className="text-xl font-bold mb-2">Invalid invite</h1>
        <p className="text-muted">This invite link looks malformed.</p>
      </div>
    );
  }

  const supabase = await createClient();
  const { data: userRes } = await supabase.auth.getUser();
  if (!userRes.user) {
    redirect(`/sign-in?next=${encodeURIComponent(`/join?token=${token}`)}`);
  }

  const admin = createAdminClient();
  const { data: invite } = await admin
    .from("household_invites")
    .select("id, household_id, email, expires_at, accepted_at")
    .eq("token", token)
    .maybeSingle();

  if (!invite) return <div className="card"><p>This invite no longer exists.</p></div>;
  if (invite.accepted_at) return <div className="card"><p>This invite was already used.</p></div>;
  if (new Date(invite.expires_at).getTime() < Date.now()) {
    return <div className="card"><p>This invite has expired.</p></div>;
  }
  if (invite.email.toLowerCase() !== userRes.user.email?.toLowerCase()) {
    return (
      <div className="card">
        <p>This invite was sent to a different email address. Sign in with that address to accept it.</p>
      </div>
    );
  }

  const { data: current } = await admin.from("household_members").select("household_id").eq("user_id", userRes.user.id).limit(1).maybeSingle();
  if (current && current.household_id !== invite.household_id) {
    return <div className="card"><p>You already belong to a home. Each account can be in one home at a time.</p></div>;
  }
  if (!current) {
    const { error } = await admin.from("household_members").insert({ household_id: invite.household_id, user_id: userRes.user.id, role: "member" });
    if (error) throw new Error("Couldn't join. Try the link again.");
  }
  await admin.from("household_invites").update({ accepted_at: new Date().toISOString() }).eq("id", invite.id);
  redirect("/");
}
