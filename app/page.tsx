import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AreaTile } from "@/components/areas/AreaTile";
import { AlertsWidget } from "@/components/home/AlertsWidget";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createClient();
  const { data: userRes } = await supabase.auth.getUser();
  if (!userRes.user) redirect("/sign-in");

  const [{ data: areas }, { data: alerts }] = await Promise.all([
    supabase
      .from("areas")
      .select("id, name, icon, color, sort_order")
      .order("sort_order", { ascending: true }),
    supabase
      .from("items")
      .select("id, name, expiration_date, is_low, area_id")
      .is("deleted_at", null)
      .order("expiration_date", { ascending: true })
      .limit(50),
  ]);

  const itemCounts = new Map<string, number>();
  (alerts ?? []).forEach((it) => itemCounts.set(it.area_id, (itemCounts.get(it.area_id) ?? 0) + 1));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Home</h1>
        <p className="text-muted text-sm">Pick an area or scan a fridge.</p>
      </header>

      <AlertsWidget items={alerts ?? []} />

      <section>
        <h2 className="text-sm font-semibold text-muted uppercase tracking-wide mb-2">Areas</h2>
        <div className="grid grid-cols-2 gap-3">
          {(areas ?? []).map((a) => (
            <AreaTile key={a.id} area={a} itemCount={itemCounts.get(a.id) ?? 0} />
          ))}
          <Link
            href="/settings/areas"
            className="card border-dashed flex items-center justify-center text-muted hover:text-fg"
          >
            + Add area
          </Link>
        </div>
      </section>
    </div>
  );
}
