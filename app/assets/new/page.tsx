import { AssetForm } from "@/components/assets/AssetForm";
import { pageContext } from "@/lib/page";

export const metadata = { title: "Add an appliance" };

export default async function NewAssetPage({ searchParams }: { searchParams: Promise<{ area?: string }> }) {
  const { area } = await searchParams;
  const { db, household } = await pageContext();
  const { data } = await db.from("areas").select("id, name").eq("household_id", household.household_id).neq("kind", "storage").order("sort_order");
  return <div className="space-y-5"><h1>Add an appliance</h1><AssetForm areas={data ?? []} areaId={area} /></div>;
}
