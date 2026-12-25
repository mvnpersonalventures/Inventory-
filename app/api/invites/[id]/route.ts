import { dbFail, withHousehold } from "@/lib/api";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return withHousehold(async ({ db }) => {
    const { error } = await db.from("household_invites").delete().eq("id", id).is("accepted_at", null);
    return error ? dbFail(error) : Response.json({ ok: true });
  });
}
