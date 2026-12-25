import { PlanBoard } from "@/components/plan/PlanBoard";
import { loadHome } from "@/lib/home/load";
import { pageContext } from "@/lib/page";

export const metadata = { title: "To-do" };

export default async function PlanPage() {
  const { db, household, today } = await pageContext();
  const { work, tasks, projects, areas, assets, parts } = await loadHome(db, household.household_id, today);
  return <PlanBoard work={work} tasks={tasks} projects={projects} rooms={areas} assets={assets} parts={parts} today={today} />;
}
