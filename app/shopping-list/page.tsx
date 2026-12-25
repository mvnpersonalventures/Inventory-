import { pageContext } from "@/lib/page";
import { ShoppingList } from "@/components/shopping/ShoppingList";

export const metadata = { title: "Shopping list" };

export default async function ShoppingListPage() {
  const { db, household } = await pageContext();
  const { data: items } = await db
    .from("shopping_list_items")
    .select("id, name, quantity, unit, completed_at")
    .eq("household_id", household.household_id)
    .order("completed_at", { ascending: true, nullsFirst: true })
    .order("created_at", { ascending: false })
    .limit(300);
  return (
    <div className="space-y-4">
      <h1 >Shopping list</h1>
      <ShoppingList initial={items ?? []} />
    </div>
  );
}
