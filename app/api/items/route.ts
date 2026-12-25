import { dbFail, withBody } from "@/lib/api";
import { NewItemRequest } from "@/lib/schemas/api";

export async function POST(req: Request) {
  return withBody(req, NewItemRequest, async (body, { db, household, user }) => {
    const { data, error } = await db.from("items")
      .insert({ ...body, household_id: household.household_id, created_by: user.id }).select("id").single();
    return error ? dbFail(error) : Response.json(data, { status: 201 });
  });
}
