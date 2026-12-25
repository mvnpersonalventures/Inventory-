"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus } from "lucide-react";
import { HouseView, type ViewRoom } from "@/components/house/HouseView";
import { api, messageOf } from "@/lib/client";
import { generateHouse, type HouseSpec } from "@/lib/home/layout";

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="row justify-between" role="group" aria-label={label}>
      <span>{label}</span>
      <span className="flex items-center gap-1">
        <button type="button" className="size-11 grid place-items-center text-accent disabled:opacity-30" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Fewer ${label.toLowerCase()}`}><Minus size={20} /></button>
        <output className="w-6 text-center font-semibold tabular-nums">{value}</output>
        <button type="button" className="size-11 grid place-items-center text-accent disabled:opacity-30" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`More ${label.toLowerCase()}`}><Plus size={20} /></button>
      </span>
    </div>
  );
}

export function HouseWizard() {
  const router = useRouter();
  const [spec, setSpec] = useState<HouseSpec>({ square_feet: 2000, floors: 2, bedrooms: 3, bathrooms: 2, garage: true, basement: false, attic: true });
  const [sqft, setSqft] = useState("2000");
  const [year, setYear] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<HouseSpec>) => setSpec((s) => ({ ...s, ...patch }));

  const rooms: ViewRoom[] = generateHouse(spec).map((r) => ({ ...r, id: r.name, status: "ok", note: null, objects: [] }));

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/house", "POST", { ...spec, year_built: year ? Number(year) : null });
      router.push("/");
      router.refresh();
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={create} className="space-y-5">
      <header>
        <h1>Build your house</h1>
        <p className="text-muted mt-1">Answer a few questions for a starting model. You can move, resize and rename every room afterwards, and add photos any time.</p>
      </header>
      {/* A preview: its room links lead nowhere yet. */}
      <div inert className="[&_button]:hidden" key={JSON.stringify(spec)}><HouseView rooms={rooms} hasAttic={spec.attic} /></div>
      <div className="rows">
        <Stepper label="Floors" value={spec.floors} min={1} max={3} onChange={(floors) => set({ floors })} />
        <Stepper label="Bedrooms" value={spec.bedrooms} min={0} max={10} onChange={(bedrooms) => set({ bedrooms })} />
        <Stepper label="Bathrooms" value={spec.bathrooms} min={1} max={8} onChange={(bathrooms) => set({ bathrooms })} />
        {(["garage", "basement", "attic"] as const).map((k) => (
          <label key={k} className="row justify-between capitalize cursor-pointer">
            {k}
            <input type="checkbox" className="size-6 accent-accent" checked={spec[k]} onChange={(e) => set({ [k]: e.target.checked })} />
          </label>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="sqft">Square feet</label>
          <input id="sqft" className="input" type="number" inputMode="numeric" min={200} max={20000} required value={sqft}
            onChange={(e) => { setSqft(e.target.value); const n = Number(e.target.value); if (Number.isInteger(n) && n >= 200 && n <= 20000) set({ square_feet: n }); }} />
        </div>
        <div>
          <label className="label" htmlFor="year">Year built (optional)</label>
          <input id="year" className="input" type="number" inputMode="numeric" min={1600} max={2200} placeholder="1995" value={year} onChange={(e) => setYear(e.target.value)} />
        </div>
      </div>
      {error && <p role="alert" className="text-danger text-sm">{error}</p>}
      <button className="btn-primary w-full" disabled={busy}>{busy ? "Building…" : "Build my house"}</button>
    </form>
  );
}
