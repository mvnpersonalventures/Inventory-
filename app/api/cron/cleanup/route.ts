import { isCron } from "@/lib/cron";
import { removePhotos } from "@/lib/house/photos";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;

/** Daily. Deletes photos that belong to no room: floor plans already read, abandoned uploads, deleted rooms. */
export async function GET(req: Request) {
  if (!isCron(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const db = createAdminClient();
  // Leaves today's uploads alone, in case someone is still reviewing them.
  const before = new Date(Date.now() - 24 * 3600_000).toISOString();
  let removed = 0;
  for (;;) {
    const { data, error } = await db.from("area_photos").select("id, household_id").is("area_id", null).lt("created_at", before).order("created_at").limit(200);
    if (error) throw new Error(error.message);
    if (data.length === 0) return Response.json({ removed });
    await removePhotos(data);
    removed += data.length;
  }
}
