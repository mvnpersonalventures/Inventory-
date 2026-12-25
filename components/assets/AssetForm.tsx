"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, messageOf } from "@/lib/client";
import { ASSET_KINDS, CATALOG, kindOf, type AssetKindKey } from "@/lib/home/catalog";
import type { Database } from "@/lib/supabase/types";

type Row = Database["public"]["Tables"]["assets"]["Row"];

export function AssetForm({ asset, areas, areaId }: { asset?: Row; areas: { id: string; name: string }[]; areaId?: string }) {
  const router = useRouter();
  const [kind, setKind] = useState<AssetKindKey>((asset?.kind as AssetKindKey) ?? "refrigerator");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const info = kindOf(kind);
  const shortName = info.label.replace(/ \(.*/, "");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const f = new FormData(e.currentTarget);
    const text = (k: string) => (f.get(k) as string)?.trim() || null;
    const num = (k: string) => (text(k) === null ? null : Number(text(k)));
    const body = {
      name: text("name") ?? shortName, area_id: text("area_id"), brand: text("brand"), model: text("model"), serial: text("serial"),
      installed_on: text("installed_on"), condition: text("condition"), life_years: num("life_years"),
      replacement_cost: num("replacement_cost"), warranty_until: text("warranty_until"), notes: text("notes"),
    };
    try {
      const { id } = asset ? await api<{ id: string }>(`/api/assets/${asset.id}`, "PATCH", body) : await api<{ id: string }>("/api/assets", "POST", { kind, ...body });
      router.push(`/assets/${id}`);
      router.refresh();
      setBusy(false);
    } catch (e) { setError(messageOf(e)); setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {!asset && (
        <div>
          <label className="label" htmlFor="kind">What is it?</label>
          <select id="kind" className="input" value={kind} onChange={(e) => setKind(e.target.value as AssetKindKey)}>
            {ASSET_KINDS.map((k) => <option key={k} value={k}>{CATALOG[k].label}</option>)}
          </select>
          {info.maintenance.length > 0 && <p className="text-sm text-muted mt-1.5">Adds upkeep: {info.maintenance.map((m) => m.title.toLowerCase()).join(", ")}.</p>}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field id="name" label="Name"><input id="name" name="name" className="input" maxLength={80} defaultValue={asset?.name} placeholder={shortName} /></Field>
        <Field id="area_id" label="Room">
          <select id="area_id" name="area_id" className="input" defaultValue={asset?.area_id ?? areaId ?? ""}>
            <option value="">Whole house</option>{areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Field>
        <Field id="installed_on" label="Installed"><input id="installed_on" name="installed_on" type="date" className="input" defaultValue={asset?.installed_on ?? ""} /></Field>
        <Field id="condition" label="Condition">
          <select id="condition" name="condition" className="input" defaultValue={asset?.condition ?? "good"}>
            <option value="good">Working well</option><option value="fair">Showing its age</option><option value="poor">Acting up</option>
          </select>
        </Field>
      </div>
      <p className="text-sm text-muted">A rough install date is fine. It drives the replacement forecast.</p>
      <details open={Boolean(asset)}>
        <summary className="cursor-pointer font-medium py-2">Brand, cost and warranty</summary>
        <div className="grid grid-cols-2 gap-3 mt-2">
          <Field id="brand" label="Brand"><input id="brand" name="brand" className="input" maxLength={80} defaultValue={asset?.brand ?? ""} /></Field>
          <Field id="model" label="Model"><input id="model" name="model" className="input" maxLength={80} defaultValue={asset?.model ?? ""} /></Field>
          <Field id="serial" label="Serial number"><input id="serial" name="serial" className="input" maxLength={80} defaultValue={asset?.serial ?? ""} /></Field>
          <Field id="warranty_until" label="Warranty ends"><input id="warranty_until" name="warranty_until" type="date" className="input" defaultValue={asset?.warranty_until ?? ""} /></Field>
          <Field id="replacement_cost" label="Cost to replace ($)"><input id="replacement_cost" name="replacement_cost" type="number" inputMode="decimal" min={0} step="any" className="input" defaultValue={asset?.replacement_cost ?? ""} placeholder={String(info.cost)} /></Field>
          <Field id="life_years" label="Expected life (years)"><input id="life_years" name="life_years" type="number" inputMode="decimal" min={1} max={150} step="any" className="input" defaultValue={asset?.life_years ?? ""} placeholder={String(info.life)} /></Field>
          <div className="col-span-2"><Field id="notes" label="Notes"><textarea id="notes" name="notes" className="input" rows={3} maxLength={2000} defaultValue={asset?.notes ?? ""} placeholder="Filter part number, shutoff valve location…" /></Field></div>
        </div>
      </details>
      {error && <p role="alert" className="text-danger text-sm">{error}</p>}
      <button className="btn-primary w-full" disabled={busy}>{busy ? "Saving…" : asset ? "Save changes" : "Add appliance"}</button>
    </form>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return <div><label className="label" htmlFor={id}>{label}</label>{children}</div>;
}
