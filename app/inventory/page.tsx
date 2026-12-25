import Link from "next/link";
import { Camera, ChevronRight, Plus, Search, ShoppingBasket } from "lucide-react";
import { AreaIcon } from "@/components/areas/icons";
import { ItemList } from "@/components/items/ItemList";
import { pageContext } from "@/lib/page";

export const metadata = { title: "Inventory" };

const COLUMNS = "id, name, brand, quantity, unit, expiration_date, is_low";

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ q?: string; low?: string }> }) {
  const { q = "", low } = await searchParams;
  const { db, household, today } = await pageContext();
  const id = household.household_id;
  // Only letters and digits reach the filter string.
  const words = q.split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 5);
  const searching = words.length > 0 || Boolean(low);

  let results = db.from("items").select(COLUMNS).eq("household_id", id).is("deleted_at", null);
  for (const w of words) results = results.or(`name.ilike.%${w}%,brand.ilike.%${w}%`);
  if (low) results = results.eq("is_low", true);

  const [areas, list, found] = await Promise.all([
    db.from("areas").select("id, name, icon, items(count)").eq("household_id", id).is("items.deleted_at", null).order("sort_order"),
    db.from("shopping_list_items").select("id", { count: "exact", head: true }).eq("household_id", id).is("completed_at", null),
    searching ? results.order("name").limit(200) : null,
  ]);
  if (areas.error) throw new Error("Couldn't load your inventory.");
  // Places you use first, then the rest.
  const places = areas.data.map((a) => ({ ...a, count: (a.items as unknown as { count: number }[])[0]?.count ?? 0 })).sort((a, b) => Number(b.count > 0) - Number(a.count > 0));

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <h1>Inventory</h1>
        <Link href="/items/new" className="btn-secondary"><Plus size={18} /> Add item</Link>
      </header>
      <form className="relative" role="search">
        <Search size={18} className="absolute left-3.5 top-3.5 text-muted" aria-hidden />
        <input className="input pl-10" type="search" name="q" defaultValue={q} placeholder="Search everything you own" aria-label="Search inventory" enterKeyHint="search" />
      </form>
      {searching ? (
        <section className="space-y-3">
          <div className="flex justify-between"><h2>{low ? "Running low" : `Results for “${q}”`}</h2><Link href="/inventory" className="text-accent font-medium">Clear</Link></div>
          <ItemList items={found?.data ?? []} today={today} empty="Nothing matches." />
        </section>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Link href="/scan" className="btn-primary min-h-14"><Camera size={20} /> Scan a shelf</Link>
            <Link href="/shopping-list" className="btn-secondary min-h-14"><ShoppingBasket size={20} /> Shopping{list.count ? ` (${list.count})` : ""}</Link>
          </div>
          <Link href="/inventory?low=1" className="chip">Running low</Link>
          <ul className="rows">
            {places.map((a) => (
              <li key={a.id}><Link href={`/areas/${a.id}`} className="row">
                <AreaIcon name={a.icon} /><span className="flex-1">{a.name}</span>
                <span className="text-sm text-muted">{a.count || ""}</span><ChevronRight size={18} className="text-muted" aria-hidden />
              </Link></li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
