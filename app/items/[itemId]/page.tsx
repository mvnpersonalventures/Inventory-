import { notFound } from "next/navigation";
import { pageContext } from "@/lib/page";
import { ItemForm } from "@/components/items/ItemForm";

export default async function ItemDetailPage({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  const { itemId } = await params;
  const { db, household } = await pageContext();
  const [{ data: item }, { data: areas }] = await Promise.all([
    db.from("items").select("*").eq("household_id", household.household_id).eq("id", itemId).is("deleted_at", null).maybeSingle(),
    db.from("areas").select("id, name").eq("household_id", household.household_id).order("sort_order"),
  ]);
  if (!item) notFound();
  return (
    <div className="space-y-4">
      <h1>Edit item</h1>
      <ItemForm item={item} areas={areas ?? []} />
    </div>
  );
}
