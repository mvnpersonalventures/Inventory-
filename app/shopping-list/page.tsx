import { createClient } from "@/lib/supabase/server";
import { ShoppingList } from "@/components/shopping/ShoppingList";

export const dynamic = "force-dynamic";

export default async function ShoppingListPage() {
  const supabase = await createClient();
  const { data: items } = await supabase
    .from("shopping_list_items")
    .select("id, name, quantity, unit, completed_at")
    .order("completed_at", { ascending: true, nullsFirst: true })
    .order("created_at", { ascending: false });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Shopping list</h1>
      <ShoppingList initial={items ?? []} />
    </div>
  );
}
