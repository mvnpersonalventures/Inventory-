"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Plus } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { api, messageOf } from "@/lib/client";

type Home = { household_id: string; name: string };

/** Chats and half-built houses belong to one home, so they don't follow you to the next. */
export function enterHome(path = "/") {
  sessionStorage.clear();
  window.location.assign(path);
}

/** The home's name. With more than one home, tapping it switches between them. */
export function HomeSwitcher({ homes, current }: { homes: Home[]; current: Home }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (homes.length < 2) return <h1 className="min-w-0 truncate">{current.name}</h1>;
  async function pick(id: string) {
    if (id === current.household_id) return setOpen(false);
    try { await api("/api/households/switch", "POST", { id }); enterHome(); } catch (e) { setError(messageOf(e)); }
  }
  return (
    <>
      <h1 className="min-w-0"><button type="button" onClick={() => setOpen(true)} className="flex min-h-11 max-w-full items-center gap-1.5" aria-label={`${current.name}. Switch home`}><span className="truncate">{current.name}</span><ChevronDown size={20} className="shrink-0 text-muted" aria-hidden /></button></h1>
      {open && (
        <Sheet title="Your homes" onClose={() => setOpen(false)}>
          <ul className="rows">
            {homes.map((h) => (
              <li key={h.household_id}><button type="button" className="row w-full text-left font-medium" aria-current={h.household_id === current.household_id} onClick={() => pick(h.household_id)}>
                <span className="flex-1">{h.name}</span>{h.household_id === current.household_id && <Check size={20} className="text-accent" aria-hidden />}
              </button></li>
            ))}
          </ul>
          {error && <p role="alert" className="text-danger text-sm">{error}</p>}
          <Link href="/onboarding" className="btn-secondary w-full"><Plus size={18} aria-hidden /> Add another home</Link>
        </Sheet>
      )}
    </>
  );
}
