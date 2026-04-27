import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ItemForm } from "@/components/items/ItemForm";

export const dynamic = "force-dynamic";

export default async function NewItemPage({
  searchParams,
}: {
  searchParams: Promise<{ area?: string }>;
}) {
  const { area } = await searchParams;
  const supabase = await createClient();
  const { data: areas } = await supabase.from("areas").select("id, name").order("sort_order");
  if (!areas || areas.length === 0) redirect("/onboarding");
  const areaId = area && areas.some((a) => a.id === area) ? area : areas[0]!.id;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">New item</h1>
      <ItemForm item={{ area_id: areaId, name: "", quantity: 1, unit: "count" }} areas={areas} />
    </div>
  );
}
