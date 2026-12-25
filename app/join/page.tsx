import Link from "next/link";
import { redirect } from "next/navigation";
import { JoinHome } from "@/components/homes/JoinHome";
import { SignOut } from "@/components/settings/SignOut";
import { openInvites } from "@/lib/invites";
import { getUser } from "@/lib/supabase/server";

export const metadata = { title: "Join a home" };

export default async function JoinPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const user = await getUser();
  if (!user?.email) redirect(`/sign-in?next=${encodeURIComponent(`/join?token=${token ?? ""}`)}`);
  // Only invites to this person's verified email are looked at, so a link
  // passed to someone else reveals nothing about the home.
  const invite = (await openInvites(user.email)).find((i) => i.token === token);
  return (
    <div className="mx-auto max-w-sm space-y-6 pt-16">
      {invite ? (
        <>
          <header><h1 className="text-3xl">Join {invite.name}</h1><p className="mt-2 text-muted">You&apos;ll share its rooms, photos, lists and to-dos with everyone there.</p></header>
          <JoinHome id={invite.id} name={invite.name} />
        </>
      ) : (
        <>
          <header><h1 className="text-3xl">This invite doesn&apos;t work</h1><p className="mt-2 text-muted">It may have been used, canceled or expired, or it was sent to a different email. You&apos;re signed in as {user.email}.</p></header>
          <Link href="/" className="btn-primary w-full">Go to my home</Link>
          <SignOut />
        </>
      )}
    </div>
  );
}
