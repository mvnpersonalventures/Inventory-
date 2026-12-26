import Link from "next/link";
import { notFound } from "next/navigation";
import { Camera, ChevronRight, Plus } from "lucide-react";
import { AreaIcon } from "@/components/areas/icons";
import { RiskLabel } from "@/components/assets/ForecastText";
import { RoomModel } from "@/components/house/RoomModel";
import { RoomPhotos } from "@/components/house/RoomPhotos";
import { ItemList } from "@/components/items/ItemList";
import { WorkRow } from "@/components/plan/WorkRow";
import { loadHome } from "@/lib/home/load";
import { toView } from "@/lib/home/view";
import { feet } from "@/lib/house/space";
import { sortWork } from "@/lib/home/planner";
import { pageContext } from "@/lib/page";

export default async function AreaPage({ params }: { params: Promise<{ areaId: string }> }) {
  const { areaId } = await params;
  const { db, household, today } = await pageContext();
  const home = await loadHome(db, household.household_id, today);
  const area = home.areas.find((a) => a.id === areaId);
  if (!area) notFound();
  const { data: items, error } = await db.from("items").select("id, name, brand, quantity, unit, expiration_date, is_low")
    .eq("area_id", areaId).is("deleted_at", null).order("name");
  if (error) throw new Error("Couldn't load this room.");

  const inside = home.areas.filter((a) => a.parent_id === areaId);
  const parent = home.areas.find((a) => a.id === area.parent_id);
  const assets = home.assets.filter((a) => a.area_id === areaId);
  const assetIds = new Set(assets.map((a) => a.id));
  const mine = new Set([
    ...home.tasks.filter((t) => t.area_id === areaId || assetIds.has(t.asset_id ?? "")).map((t) => t.id),
    ...home.projects.filter((p) => p.area_id === areaId || assetIds.has(p.asset_id ?? "")).map((p) => p.id),
  ]);
  const work = sortWork(home.work.filter((w) => mine.has(w.id)), today);

  const placed = area.kind === "storage" ? undefined : toView(home, today).rooms.find((r) => r.id === areaId);

  return (
    <div className="space-y-7">
      <header>
        <h1>{area.name}</h1>
        <p className="text-muted">
          {parent ? <>In the <Link href={`/areas/${parent.id}`} className="underline">{parent.name}</Link></> : area.w ? `${area.size_estimated ? "About " : ""}${feet(area.w)} × ${feet(area.d!)}${area.floor_material && area.floor_material !== "other" ? `, ${area.floor_material} floor` : ""}` : <Link href="/house" className="underline">Place it on your floor plan</Link>}
        </p>
      </header>

      {placed && <RoomModel room={placed} key={area.id} />}

      {area.kind !== "storage" && area.floor !== null && (
        <RoomPhotos room={{ id: area.id, name: area.name }} photos={home.photos.filter((p) => p.area_id === area.id).map((p) => ({
          ...p, pins: home.assets.flatMap((a) => (a.photo_id === p.id && a.pin_x !== null && a.pin_y !== null ? [{ id: a.id, name: a.name, x: a.pin_x, y: a.pin_y, level: a.forecast?.level ?? null }] : [])),
        }))} />
      )}

      {inside.length > 0 && (
        <ul className="rows">
          {inside.map((a) => <li key={a.id}><Link href={`/areas/${a.id}`} className="row"><AreaIcon name={a.icon} /><span className="flex-1 font-medium">{a.name}</span><ChevronRight size={18} className="text-muted" aria-hidden /></Link></li>)}
        </ul>
      )}

      {work.length > 0 && <section className="space-y-2"><h2>To do here</h2><ul className="rows">{work.slice(0, 8).map((w) => <WorkRow key={w.id} work={w} today={today} />)}</ul></section>}

      {area.kind !== "storage" && (
        <section className="space-y-2">
          <div className="flex items-center justify-between"><h2>Appliances and systems</h2><Link href={`/assets/new?area=${area.id}`} className="chip"><Plus size={16} aria-hidden /> Add</Link></div>
          {assets.length ? (
            <ul className="rows">{assets.map((a) => <li key={a.id}><Link href={`/assets/${a.id}`} className="row"><span className="flex-1 font-medium">{a.name}</span><RiskLabel forecast={a.forecast} /></Link></li>)}</ul>
          ) : <p className="text-muted text-sm">None recorded in this room.</p>}
        </section>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2>Inventory <span className="text-muted font-normal">{items.length || ""}</span></h2>
          <span className="flex gap-2">
            <Link href={`/items/new?area=${area.id}`} className="chip"><Plus size={16} aria-hidden /> Add</Link>
            <Link href={`/scan/${area.id}`} className="chip chip-on"><Camera size={16} aria-hidden /> Scan</Link>
          </span>
        </div>
        <ItemList items={items} today={today} empty="Nothing recorded yet. Scan it with your camera or add items by hand." />
      </section>
    </div>
  );
}
