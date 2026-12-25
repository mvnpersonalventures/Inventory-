import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ScanFlow } from "@/components/scan/ScanFlow";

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
      <h1>Scan {area.name}</h1>
      <p className="text-muted">
        One photo per shelf works best, up to 8. Turn labels and dates toward the camera when you can.
      </p>
      <ScanFlow areaId={area.id} householdId={area.household_id} />
    </div>
  );
}
