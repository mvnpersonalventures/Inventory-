import Link from "next/link";
import { redirect } from "next/navigation";
import { CreateHome } from "@/components/homes/CreateHome";
import { JoinHome } from "@/components/homes/JoinHome";
import { SignOut } from "@/components/settings/SignOut";
import { listHomes } from "@/lib/household";
import { openInvites } from "@/lib/invites";
import { getUser } from "@/lib/supabase/server";

export const metadata = { title: "Add a home" };

export default async function OnboardingPage() {
  const user = await getUser();
  if (!user?.email) redirect("/sign-in");
  const [homes, invites] = await Promise.all([listHomes(), openInvites(user.email)]);
  const waiting = invites.filter((i) => !homes.some((h) => h.household_id === i.household_id));
  const first = homes.length === 0;
  return (
    <div className="mx-auto max-w-sm space-y-8 pt-12">
      <header>
        <h1 className="text-3xl">{first ? "Welcome" : "Add a home"}</h1>
        <p className="mt-2 text-muted">{waiting.length ? "Someone already invited you." : first ? "Name your home. Next you'll build a 3D model of it." : "It gets its own rooms, lists and family."}</p>
      </header>
      {waiting.map((i) => <JoinHome key={i.id} id={i.id} name={i.name} />)}
      <section className="space-y-3">
        {waiting.length > 0 && <h2>Or start a new home</h2>}
        <CreateHome first={first} />
      </section>
      {first ? (
        <div className="space-y-3 border-t border-border pt-5 text-sm text-muted">
          <p>Expecting an invite? It goes to one email address. You&apos;re signed in as {user.email}.</p>
          <SignOut />
        </div>
      ) : <Link href="/" className="btn w-full text-muted">Cancel</Link>}
    </div>
  );
}
