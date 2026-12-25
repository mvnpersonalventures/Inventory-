import { withBody, dbFail } from "@/lib/api";
import { ProjectCreate } from "@/lib/schemas/home";

export async function POST(req: Request) {
  return withBody(req, ProjectCreate, async (body, { db, household, user }) => {
    const { data, error } = await db.from("projects")
      .insert({ ...body, household_id: household.household_id, created_by: user.id }).select("id").single();
    return error ? dbFail(error) : Response.json(data, { status: 201 });
  });
}
