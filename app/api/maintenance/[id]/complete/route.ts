import { withBody, dbFail, fail } from "@/lib/api";
import { TaskComplete } from "@/lib/schemas/home";
import { today } from "@/lib/today";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return withBody(req, TaskComplete, async ({ done_on, cost }, { db }) => {
    if (done_on > (await today())) return fail("That date hasn't happened yet.");
    const { data, error } = await db.rpc("complete_maintenance", { p_task: id, p_done_on: done_on, p_cost: cost });
    if (error) return dbFail(error);
    return data ? Response.json({ next_due_on: data }) : fail("That task no longer exists.", 404);
  });
}
