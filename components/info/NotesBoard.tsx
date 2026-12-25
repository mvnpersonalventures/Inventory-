"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Phone, Plus } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { api, messageOf } from "@/lib/client";

type Note = { id: string; title: string; body: string | null; phone: string | null; urgent: boolean };
const STARTERS = [
  { title: "Water shutoff", urgent: true, hint: "Where it is and which way to turn it" },
  { title: "Gas shutoff", urgent: true, hint: "Where it is, and where the wrench is kept" },
  { title: "Breaker panel", urgent: true, hint: "Where it is, and which breaker is which" },
  { title: "Plumber", urgent: false, hint: "Who to call and what they've done here" },
  { title: "Electrician", urgent: false, hint: "Who to call" },
  { title: "Home insurance", urgent: false, hint: "Company, policy number, claims phone" },
  { title: "Paint colors", urgent: false, hint: "Brand, color and finish for each room" },
];

export function NotesBoard({ notes }: { notes: Note[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Partial<Note> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const missing = STARTERS.filter((s) => !notes.some((n) => n.title.toLowerCase() === s.title.toLowerCase()));

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try { await action(); setEditing(null); router.refresh(); } catch (e) { setError(messageOf(e)); }
    setBusy(false);
  }
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => (f.get(k) as string).trim() || null;
    const body = { title: text("title"), body: text("body"), phone: text("phone"), urgent: f.get("urgent") === "on" };
    void run(() => (editing!.id ? api(`/api/notes/${editing!.id}`, "PATCH", body) : api("/api/notes", "POST", body)));
  }
  const open = (n: Partial<Note>) => { setError(null); setEditing(n); };

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between"><h1>House info</h1><button type="button" className="btn-primary" onClick={() => open({})}><Plus size={18} aria-hidden /> Add</button></header>
      {[["In an emergency", notes.filter((n) => n.urgent)], ["Good to know", notes.filter((n) => !n.urgent)]].map(([title, list]) => (list as Note[]).length > 0 && (
        <section key={title as string} className="space-y-2">
          <h2>{title as string}</h2>
          <ul className="rows">
            {(list as Note[]).map((n) => (
              <li key={n.id} className="row">
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => open(n)}><span className="block font-medium">{n.title}</span>{n.body && <span className="block whitespace-pre-wrap text-sm text-muted">{n.body}</span>}</button>
                {n.phone && <a href={`tel:${n.phone.replace(/[^0-9+*#,]/g, "")}`} className="btn-secondary shrink-0" aria-label={`Call ${n.title}`}><Phone size={18} aria-hidden /> Call</a>}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {missing.length > 0 && (
        <section className="space-y-2">
          <h2>{notes.length ? "Worth adding" : "Write down what you'd need in a hurry"}</h2>
          <ul className="rows">{missing.map((s) => <li key={s.title}><button type="button" className="row w-full text-left" onClick={() => open(s)}><span className="flex-1"><span className="block font-medium">{s.title}</span><span className="block text-sm text-muted">{s.hint}</span></span><Plus size={18} className="text-muted" aria-hidden /></button></li>)}</ul>
        </section>
      )}
      <p className="text-sm text-muted">This page opens without a connection. Everyone in the home can see it, so keep alarm codes and passwords somewhere else.</p>
      {editing && (
        <Sheet title={editing.id ? "Edit" : editing.title ?? "Add house info"} onClose={() => setEditing(null)}>
          <form onSubmit={submit} className="space-y-4">
            <div><label className="label" htmlFor="n-title">Title</label><input id="n-title" name="title" className="input" required maxLength={80} defaultValue={editing.title} placeholder="Attic hatch" /></div>
            <div><label className="label" htmlFor="n-body">Details</label><textarea id="n-body" name="body" className="input" rows={4} maxLength={2000} defaultValue={editing.body ?? ""} placeholder={STARTERS.find((s) => s.title === editing.title)?.hint} /></div>
            <div><label className="label" htmlFor="n-phone">Phone</label><input id="n-phone" name="phone" type="tel" className="input" maxLength={40} defaultValue={editing.phone ?? ""} /></div>
            <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="urgent" className="size-6 accent-accent" defaultChecked={editing.urgent} /> Needed in an emergency</label>
            {error && <p role="alert" className="text-danger text-sm">{error}</p>}
            <div className="flex gap-2"><button className="btn-primary flex-1" disabled={busy}>Save</button>
              {editing.id && <button type="button" className="btn-danger" disabled={busy} onClick={() => confirm(`Delete ${editing.title}?`) && run(() => api(`/api/notes/${editing.id}`, "DELETE"))}>Delete</button>}</div>
          </form>
        </Sheet>
      )}
    </div>
  );
}
