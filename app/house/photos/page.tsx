import { redirect } from "next/navigation";
import { HouseBuilder } from "@/components/house/HouseBuilder";
import { loadHome } from "@/lib/home/load";
import type { DraftRoom } from "@/lib/house/draft";
import { pageContext } from "@/lib/page";

export const metadata = { title: "Add to your house" };

export default async function AddPhotosPage({ searchParams }: { searchParams: Promise<{ room?: string }> }) {
  const { room } = await searchParams;
  const { db, household, today } = await pageContext();
  const { areas } = await loadHome(db, household.household_id, today);
  const known = areas.flatMap((a): DraftRoom[] => (a.floor === null || a.x === null || a.y === null || a.w === null || a.d === null || a.kind === "storage" ? [] : [{
    key: a.id, area_id: a.id, name: a.name, icon: a.icon, kind: a.kind, floor: a.floor, w: a.w, d: a.d, at: { x: a.x, y: a.y }, estimated: a.size_estimated,
    floor_color: a.floor_color, wall_color: a.wall_color, floor_material: a.floor_material, photo_ids: [], layout: a.layout,
  }]));
  if (known.length === 0) redirect("/house");
  const only = known.find((r) => r.key === room);
  return <HouseBuilder homeId={household.household_id} today={today} known={known} only={only && { id: only.key, name: only.name }} />;
}
