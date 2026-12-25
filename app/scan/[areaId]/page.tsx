import { notFound } from "next/navigation";
import { pageContext } from "@/lib/page";
import { ScanFlow } from "@/components/scan/ScanFlow";

export default async function ScanAreaPage({
  params,
}: {
  params: Promise<{ areaId: string }>;
}) {
  const { areaId } = await params;
  const { db, household } = await pageContext();
  const { data: area } = await db
    .from("areas")
    .select("id, name, household_id")
    .eq("id", areaId)
    .eq("household_id", household.household_id)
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
