import { createClient } from "@/lib/supabase/server";
import { AreasManager } from "@/components/settings/AreasManager";

export const dynamic = "force-dynamic";

export default async function AreasSettings() {
  const supabase = await createClient();
  const { data: areas } = await supabase
    .from("areas")
    .select("id, name, icon, color, sort_order, is_default")
    .order("sort_order");
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Areas</h1>
      <AreasManager initial={areas ?? []} />
    </div>
  );
}
