import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ScanFlow } from "@/components/scan/ScanFlow";

export const dynamic = "force-dynamic";

export default async function ScanAreaPage({
  params,
}: {
  params: Promise<{ areaId: string }>;
}) {
  const { areaId } = await params;
  const supabase = await createClient();
  const { data: area } = await supabase
    .from("areas")
    .select("id, name, household_id")
    .eq("id", areaId)
    .maybeSingle();
  if (!area) notFound();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Scan: {area.name}</h1>
      <p className="text-muted text-sm">
        Take 3–8 photos covering everything in this area. Open the door, then snap each shelf.
      </p>
      <ScanFlow areaId={area.id} householdId={area.household_id} />
    </div>
  );
}
