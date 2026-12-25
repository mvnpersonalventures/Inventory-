"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sheet } from "@/components/ui/Sheet";
import { toast } from "@/components/ui/Toast";
import { api, messageOf } from "@/lib/client";

export function AssetActions({ id, name, today }: { id: string; name: string; today: string }) {
  const router = useRouter();
  const [replacing, setReplacing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(question: string, action: () => Promise<unknown>) {
    if (!confirm(question)) return;
    try { await action(); router.push("/assets"); router.refresh(); } catch (e) { alert(messageOf(e)); }
  }
  async function replace(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => (f.get(k) as string).trim() || null;
    setBusy(true);
    setError(null);
    try {
      const fresh = await api<{ id: string }>(`/api/assets/${id}/replace`, "POST", { installed_on: text("installed_on"), brand: text("brand"), model: text("model") });
      setReplacing(false);
      router.push(`/assets/${fresh.id}`);
      router.refresh();
      toast(`New ${name} added. Its upkeep starts fresh.`);
    } catch (e) { setError(messageOf(e)); }
    setBusy(false);
  }

  return (
    <div className="space-y-2">
      <button type="button" className="btn-secondary w-full" onClick={() => setReplacing(true)}>I replaced it</button>
      <div className="flex gap-2">
        <button type="button" className="btn-secondary flex-1" onClick={() => run(`Remove ${name}? Its upkeep stops.`, () => api(`/api/assets/${id}`, "PATCH", { retired: true }))}>It&apos;s gone</button>
        <button type="button" className="btn-danger" onClick={() => run(`Delete ${name} and its upkeep history?`, () => api(`/api/assets/${id}`, "DELETE"))}>Delete</button>
      </div>
      {replacing && (
        <Sheet title={`New ${name}`} onClose={() => setReplacing(false)}>
          <form onSubmit={replace} className="space-y-4">
            <p className="text-muted">It takes the old one&apos;s place, with the same upkeep and a new forecast.</p>
            <div><label className="label" htmlFor="new-installed">Installed</label><input id="new-installed" name="installed_on" type="date" className="input" required max={today} defaultValue={today} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label" htmlFor="new-brand">Brand</label><input id="new-brand" name="brand" className="input" maxLength={80} /></div>
              <div><label className="label" htmlFor="new-model">Model</label><input id="new-model" name="model" className="input" maxLength={80} /></div>
            </div>
            {error && <p role="alert" className="text-danger text-sm">{error}</p>}
            <button className="btn-primary w-full" disabled={busy}>Save</button>
          </form>
        </Sheet>
      )}
    </div>
  );
}
