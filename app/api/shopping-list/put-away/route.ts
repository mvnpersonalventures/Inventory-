import { z } from "zod";
import { dbFail, withBody } from "@/lib/api";
import { today } from "@/lib/today";

/** area_id null: bought, but not something to keep track of. */
const Body = z.object({ rows: z.array(z.object({ id: z.string().uuid(), area_id: z.string().uuid().nullable() })).min(1).max(100) });

export async function POST(req: Request) {
  return withBody(req, Body, async ({ rows }, { db }) => {
    const p_today = await today();
    // Each row can only be put away once, so a retry after a failure is safe.
    for (const r of rows) {
      const { error } = await db.rpc("put_away", { p_row: r.id, p_area: r.area_id, p_today });
      if (error) return dbFail(error);
    }
    return Response.json({ ok: true });
  });
}
