import { NotesBoard } from "@/components/info/NotesBoard";
import { pageContext } from "@/lib/page";

export const metadata = { title: "House info" };

export default async function InfoPage() {
  const { db, household } = await pageContext();
  const { data, error } = await db.from("home_notes").select("id, title, body, phone, urgent").eq("household_id", household.household_id).order("title");
  if (error) throw new Error("Couldn't load your house info.");
  return <NotesBoard notes={data} />;
}
