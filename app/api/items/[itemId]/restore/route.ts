import { dbFail, fail, withHousehold } from "@/lib/api";

export async function POST(_req: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const { itemId } = await params;
  return withHousehold(async ({ db }) => {
    const { data, error } = await db.from("items").update({ deleted_at: null }).eq("id", itemId).select("id").maybeSingle();
    if (error) return dbFail(error);
    return data ? Response.json(data) : fail("That item can't be brought back.", 404);
  });
}
