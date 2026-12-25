"use client";

import { useRouter } from "next/navigation";
import { api, messageOf } from "@/lib/client";

export function AssetActions({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  async function run(question: string, action: () => Promise<unknown>) {
    if (!confirm(question)) return;
    try { await action(); router.push("/assets"); router.refresh(); } catch (e) { alert(messageOf(e)); }
  }
  return (
    <div className="flex gap-2">
      <button type="button" className="btn-secondary flex-1" onClick={() => run(`Mark ${name} as replaced or removed? Its upkeep stops.`, () => api(`/api/assets/${id}`, "PATCH", { retired: true }))}>Replaced or removed</button>
      <button type="button" className="btn-danger" onClick={() => run(`Delete ${name} and its upkeep history?`, () => api(`/api/assets/${id}`, "DELETE"))}>Delete</button>
    </div>
  );
}
