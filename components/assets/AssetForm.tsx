"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { api, messageOf } from "@/lib/client";
import { addDays, formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { shrinkPhoto } from "@/lib/photo";
import { ASSET_KINDS, CATALOG, kindOf, type AssetKindKey } from "@/lib/home/catalog";
import type { Database } from "@/lib/supabase/types";

type Row = Database["public"]["Tables"]["assets"]["Row"];

export function AssetForm({ asset, areas, areaId }: { asset?: Row; areas: { id: string; name: string }[]; areaId?: string }) {
  const router = useRouter();
  const [kind, setKind] = useState<AssetKindKey>((asset?.kind as AssetKindKey) ?? "refrigerator");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const [label, setLabel] = useState<{ busy?: boolean; note?: string; error?: string }>({});
  const [age, setAge] = useState<number | null>(null);
  const info = kindOf(kind);
  const shortName = info.label.replace(/ \(.*/, "");

  /** Fills the form from the appliance's own label. The person still saves it. */
  async function readLabel(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setLabel({ busy: true });
    try {
      const body = new FormData();
      body.set("photo", await shrinkPhoto(file));
      const r = await api<{ kind: AssetKindKey | null; brand: string | null; model: string | null; serial: string | null; made_on: string | null; date_from: string }>("/api/assets/read-label", "POST", body);
      if (!asset && r.kind) setKind(r.kind);
      const got = [["brand", r.brand], ["model", r.model], ["serial", r.serial], ["installed_on", r.made_on]].filter((f): f is [string, string] => Boolean(f[1]));
      for (const [name, value] of got) (form.current!.elements.namedItem(name) as HTMLInputElement).value = value;
      const more = form.current!.querySelector("details");
      if (more && got.length) more.open = true;
      setLabel(got.length === 0 ? { error: "Couldn't read that label. Get closer, avoid glare, and try again." }
        : { note: `${r.made_on ? `Made around ${formatDate(r.made_on).replace(/ \d+,/, "")}, ${r.date_from === "serial" ? "worked out from the serial number" : "from the date on the label"}.` : "No date on this label, so add a rough install date."} Check the details, then save.` });
    } catch (err) { setLabel({ error: messageOf(err) }); }
  }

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
    <form ref={form} onSubmit={submit} className="space-y-4">
      <div>
        <label className={`btn-secondary w-full cursor-pointer focus-within:ring-2 focus-within:ring-accent ${label.busy ? "pointer-events-none opacity-60" : ""}`}>
          <Camera size={20} aria-hidden /> {label.busy ? <span role="status" className="animate-pulse">Reading the label…</span> : "Fill in from a photo of its label"}
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={readLabel} disabled={label.busy} />
        </label>
        {label.error ? <p role="alert" className="mt-1.5 text-sm text-danger">{label.error}</p>
          : <p role="status" className="mt-1.5 text-sm text-muted">{label.note ?? "Look inside the door, on the back or on the side. The photo is read, not kept."}</p>}
      </div>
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
        <Field id="installed_on" label="Installed"><input id="installed_on" name="installed_on" type="date" className="input" defaultValue={asset?.installed_on ?? ""} onChange={() => setAge(null)} /></Field>
        <Field id="condition" label="Condition">
          <select id="condition" name="condition" className="input" defaultValue={asset?.condition ?? "good"}>
            <option value="good">Working well</option><option value="fair">Showing its age</option><option value="poor">Acting up</option>
          </select>
        </Field>
      </div>
      <div className="space-y-2" role="group" aria-label="About how old is it?">
        <p className="text-sm text-muted">Don&apos;t know the date? About how old is it?</p>
        <div className="flex flex-wrap gap-2">
          {([[0, "New"], [3, "3 years"], [5, "5"], [10, "10"], [15, "15"], [20, "20+"]] as const).map(([years, text]) => (
            <button key={years} type="button" className={cn("chip", age === years && "chip-on")} aria-pressed={age === years}
              onClick={() => { setAge(years); (form.current!.elements.namedItem("installed_on") as HTMLInputElement).value = addDays(new Date().toISOString().slice(0, 10), -Math.round(years * 365.25)); }}>{text}</button>
          ))}
        </div>
      </div>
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
