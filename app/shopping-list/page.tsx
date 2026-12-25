import { ShoppingList } from "@/components/shopping/ShoppingList";
import { addDays } from "@/lib/dates";
import { loadHome } from "@/lib/home/load";
import { suppliesToBuy } from "@/lib/home/supplies";
import { pageContext } from "@/lib/page";

export const metadata = { title: "Shopping list" };

export default async function ShoppingListPage() {
  const { db, household, today } = await pageContext();
  const [home, list] = await Promise.all([
    loadHome(db, household.household_id, today),
    db.from("shopping_list_items").select("id, name, quantity, unit, completed_at, stocked_at, task_id, auto")
      .eq("household_id", household.household_id)
      .or(`completed_at.is.null,completed_at.gte.${addDays(today, -30)}`)
      .order("created_at", { ascending: false }).limit(300),
  ]);
  if (list.error) throw new Error("Couldn't load your list.");
  return (
    <div className="space-y-4">
      <h1>Shopping list</h1>
      <ShoppingList items={list.data} places={home.areas.map(({ id, name }) => ({ id, name }))}
        needs={suppliesToBuy(home.tasks, home.assets, home.parts, today)} />
    </div>
  );
}
