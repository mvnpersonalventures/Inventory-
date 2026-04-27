import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ItemForm } from "@/components/items/ItemForm";

export const dynamic = "force-dynamic";

export default async function ItemDetailPage({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  const { itemId } = await params;
  const supabase = await createClient();
  const [{ data: item }, { data: areas }] = await Promise.all([
    supabase.from("items").select("*").eq("id", itemId).is("deleted_at", null).maybeSingle(),
    supabase.from("areas").select("id, name").order("sort_order"),
  ]);
  if (!item) notFound();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Edit item</h1>
      <ItemForm item={item} areas={areas ?? []} />
    </div>
  );
}
