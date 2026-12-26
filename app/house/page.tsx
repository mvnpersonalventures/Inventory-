import { HouseBuilder } from "@/components/house/HouseBuilder";
import { HouseEditor } from "@/components/house/HouseEditor";
import { HouseWizard } from "@/components/house/HouseWizard";
import { loadHome } from "@/lib/home/load";
import { pageContext } from "@/lib/page";

export const metadata = { title: "Floor plan" };

export default async function HousePage({ searchParams }: { searchParams: Promise<{ by?: string }> }) {
  const { by } = await searchParams;
  const { db, household, today } = await pageContext();
  const { areas } = await loadHome(db, household.household_id, today);
  if (areas.some((a) => a.floor !== null)) return <HouseEditor initial={areas} />;
  return by === "questions" ? <HouseWizard /> : <HouseBuilder homeId={household.household_id} today={today} known={[]} />;
}
