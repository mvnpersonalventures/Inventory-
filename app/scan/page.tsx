import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function PickAreaPage() {
  const supabase = await createClient();
  const { data: areas } = await supabase.from("areas").select("id, name").order("sort_order");
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Pick an area to scan</h1>
      <ul className="space-y-2">
        {(areas ?? []).map((a) => (
          <li key={a.id}>
            <Link href={`/scan/${a.id}`} className="card flex items-center justify-between hover:border-accent/40">
              <span className="font-medium">{a.name}</span>
              <span className="text-accent">Scan →</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
