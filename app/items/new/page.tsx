import { redirect } from "next/navigation";
import { pageContext } from "@/lib/page";
import { ItemForm } from "@/components/items/ItemForm";

export default async function NewItemPage({
  searchParams,
}: {
  searchParams: Promise<{ area?: string }>;
}) {
  const { area } = await searchParams;
  const { db, household } = await pageContext();
  const { data: areas } = await db.from("areas").select("id, name").eq("household_id", household.household_id).order("sort_order");
  if (!areas || areas.length === 0) redirect("/onboarding");
  const areaId = area && areas.some((a) => a.id === area) ? area : areas[0]!.id;
  return (
    <div className="space-y-4">
      <h1>New item</h1>
      <ItemForm item={{ area_id: areaId, name: "", quantity: 1, unit: "count" }} areas={areas} />
    </div>
  );
}
