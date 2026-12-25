import { HouseEditor } from "@/components/house/HouseEditor";
import { HouseWizard } from "@/components/house/HouseWizard";
import { loadHome } from "@/lib/home/load";
import { pageContext } from "@/lib/page";

export const metadata = { title: "Floor plan" };

export default async function HousePage() {
  const { db, household, today } = await pageContext();
  const { areas } = await loadHome(db, household.household_id, today);
  return areas.some((a) => a.floor !== null) ? <HouseEditor initial={areas} /> : <HouseWizard />;
}
