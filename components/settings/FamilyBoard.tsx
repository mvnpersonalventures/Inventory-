"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { enterHome } from "@/components/homes/HomeSwitcher";
import { InviteForm } from "@/components/settings/InviteForm";
import { Sheet } from "@/components/ui/Sheet";
import { toast } from "@/components/ui/Toast";
import { api, messageOf } from "@/lib/client";
import { formatDate } from "@/lib/dates";

type Person = { user_id: string; role: "owner" | "member"; email: string };
type Invite = { id: string; email: string; expires_at: string };

export function FamilyBoard({ home, me, people, invites }: { home: { id: string; name: string; owner: boolean }; me: string; people: Person[]; invites: Invite[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [person, setPerson] = useState<Person | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function run(action: () => Promise<unknown>, after: () => void = () => router.refresh()) {
    setBusy(true);
    setError(null);
    try { await action(); after(); } catch (e) { setError(messageOf(e)); }
    setBusy(false);
  }
  const member = (p: Person, action: "remove" | "owner") => api("/api/households/members", "POST", { user_id: p.user_id, action });
  const alert = error && <p role="alert" className="text-danger text-sm">{error}</p>;

  return (
    <div className="space-y-7">
      <h1>Home and family</h1>
      {!person && !deleting && alert}

      {home.owner && (
        <form className="space-y-1" onSubmit={(e) => { e.preventDefault(); const name = new FormData(e.currentTarget).get("name"); void run(() => api("/api/households", "PATCH", { name }), () => { toast("Name saved."); router.refresh(); }); }}>
          <label className="label" htmlFor="home-name">Home name</label>
          <div className="flex gap-2"><input id="home-name" name="name" className="input flex-1" required maxLength={80} defaultValue={home.name} key={home.name} /><button className="btn-secondary" disabled={busy}>Save</button></div>
        </form>
      )}

      <section className="space-y-2">
        <h2>People</h2>
        <ul className="rows">
          {people.map((p) => {
            const body = <><span className="min-w-0 flex-1 truncate">{p.email}{p.user_id === me && <span className="text-muted"> (you)</span>}</span><span className="text-sm text-muted">{p.role === "owner" ? "Owner" : "Member"}</span></>;
            return <li key={p.user_id}>{home.owner && p.user_id !== me ? <button type="button" className="row w-full text-left" onClick={() => { setError(null); setPerson(p); }}>{body}</button> : <div className="row">{body}</div>}</li>;
          })}
        </ul>
        <p className="text-sm text-muted">Everyone can see and edit everything in this home. Owners can also invite and remove people.</p>
      </section>

      {home.owner && (
        <section className="space-y-3">
          <h2>Invite someone</h2>
          <InviteForm />
          {invites.length > 0 && (
            <ul className="rows">{invites.map((i) => (
              <li key={i.id} className="row"><span className="min-w-0 flex-1"><span className="block truncate">{i.email}</span><span className="block text-sm text-muted">Expires {formatDate(i.expires_at)}</span></span>
                <button type="button" className="btn text-danger" disabled={busy} aria-label={`Cancel invite to ${i.email}`} onClick={() => run(() => api(`/api/invites/${i.id}`, "DELETE"))}>Cancel</button></li>
            ))}</ul>
          )}
        </section>
      )}

      <section className="space-y-2 border-t border-border pt-5">
        {people.length > 1 && <button type="button" className="btn-secondary w-full" disabled={busy} onClick={() => confirm(`Leave ${home.name}? You'll lose access. Everyone else keeps it.`) && run(() => member(people.find((p) => p.user_id === me)!, "remove"), enterHome)}>Leave this home</button>}
        {home.owner && <button type="button" className="btn-danger w-full" onClick={() => { setError(null); setDeleting(true); }}>Delete this home</button>}
      </section>

      {person && (
        <Sheet title={person.email} onClose={() => setPerson(null)}>
          {alert}
          {person.role !== "owner" && <button type="button" className="btn-secondary w-full" disabled={busy} onClick={() => run(() => member(person, "owner"), () => { setPerson(null); router.refresh(); })}>Make an owner</button>}
          <button type="button" className="btn-danger w-full" disabled={busy} onClick={() => run(() => member(person, "remove"), () => { setPerson(null); router.refresh(); })}>Remove from {home.name}</button>
          <p className="text-sm text-muted">They lose access right away. What they added stays.</p>
        </Sheet>
      )}
      {deleting && (
        <Sheet title={`Delete ${home.name}?`} onClose={() => setDeleting(false)}>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const typed = new FormData(e.currentTarget).get("confirm"); void run(() => api("/api/households", "DELETE", { id: home.id, confirm: typed }), enterHome); }}>
            <p>Its rooms, photos, appliances, history and lists are erased for {people.length > 1 ? `all ${people.length} people` : "good"}. This can&apos;t be undone. Your account stays.</p>
            <div><label className="label" htmlFor="confirm-home">Type {home.name} to confirm</label><input id="confirm-home" name="confirm" className="input" autoComplete="off" required /></div>
            {alert}
            <button className="btn-danger w-full" disabled={busy}>{busy ? "Deleting…" : "Delete this home"}</button>
          </form>
        </Sheet>
      )}
    </div>
  );
}
