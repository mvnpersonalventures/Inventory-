import { dbFail, fail, withHousehold } from "@/lib/api";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return withHousehold(async ({ db }) => {
    const { data, error } = await db.rpc("undo_maintenance", { p_task: id });
    if (error) return dbFail(error);
    return data ? Response.json({ ok: true }) : fail("That can't be undone anymore.", 409);
  });
}
