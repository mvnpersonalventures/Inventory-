import { z } from "zod";
import { dbFail, fail, withBody } from "@/lib/api";
import { ShoppingListItemMutation } from "@/lib/schemas/api";

/** One item, or a whole list from the assistant. */
const Body = z.union([ShoppingListItemMutation, z.array(ShoppingListItemMutation).min(1).max(60)]);

export async function POST(req: Request) {
  return withBody(req, Body, async (body, { db, household, user }) => {
    const rows = (Array.isArray(body) ? body : [body]).map((r) => ({ ...r, household_id: household.household_id, added_by: user.id }));
    const { data, error } = await db.from("shopping_list_items").insert(rows).select("id");
    if (error?.code === "23505") return fail("That's already on your list.", 409);
    if (error) return dbFail(error);
    return Response.json(Array.isArray(body) ? data : data[0], { status: 201 });
  });
}
