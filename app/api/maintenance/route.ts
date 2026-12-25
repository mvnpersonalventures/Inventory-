import { withBody, dbFail } from "@/lib/api";
import { TaskCreate } from "@/lib/schemas/home";

export async function POST(req: Request) {
  return withBody(req, TaskCreate, async (body, { db, household }) => {
    const { data, error } = await db.from("maintenance_tasks")
      .insert({ ...body, household_id: household.household_id }).select("id").single();
    return error ? dbFail(error) : Response.json(data, { status: 201 });
  });
}
