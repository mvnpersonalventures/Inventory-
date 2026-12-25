import { dbFail, withBody } from "@/lib/api";
import { NoteBody } from "@/lib/schemas/home";

export async function POST(req: Request) {
  return withBody(req, NoteBody, async (body, { db, household }) => {
    const { data, error } = await db.from("home_notes").insert({ ...body, household_id: household.household_id }).select("id").single();
    return error ? dbFail(error) : Response.json(data, { status: 201 });
  });
}
