import Link from "next/link";
import { notFound } from "next/navigation";
import { Camera, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { ItemList } from "@/components/items/ItemList";

export const dynamic = "force-dynamic";

export default async function AreaPage({
  params,
}: {
  params: Promise<{ areaId: string }>;
}) {
  const { areaId } = await params;
  const supabase = await createClient();
  const [{ data: area }, { data: items }] = await Promise.all([
    supabase.from("areas").select("id, name").eq("id", areaId).maybeSingle(),
    supabase
      .from("items")
      .select("id, name, brand, quantity, unit, expiration_date, is_low, primary_photo_path")
      .eq("area_id", areaId)
      .is("deleted_at", null)
      .order("name", { ascending: true }),
  ]);
  if (!area) notFound();

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{area.name}</h1>
          <p className="text-muted text-sm">{items?.length ?? 0} items</p>
        </div>
        <div className="flex gap-2">
          <Link href={`/items/new?area=${area.id}`} className="btn-secondary" aria-label="Add item">
            <Plus size={18} />
          </Link>
          <Link href={`/scan/${area.id}`} className="btn-primary">
            <Camera size={18} />
            Scan
          </Link>
        </div>
      </header>

      <ItemList items={items ?? []} />
    </div>
  );
}
