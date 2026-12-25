import * as webpush from "web-push";
import { isCron } from "@/lib/cron";
import { addDays, toIso } from "@/lib/dates";
import { serverEnv } from "@/lib/env.server";
import { buildReminder } from "@/lib/home/reminder";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;

/** Daily, from Vercel Cron, which sends CRON_SECRET as a bearer token. */
export async function GET(req: Request) {
  if (!isCron(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const env = serverEnv();
  if (!env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT)
    return Response.json({ error: "Push keys are not configured" }, { status: 503 });
  webpush.setVapidDetails(env.VAPID_SUBJECT, env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);

  const db = createAdminClient();
  const today = toIso(new Date());
  let sent = 0;
  let failed = 0;

  // Each pass handles devices not yet marked today, so a rerun resumes.
  for (;;) {
    const { data: subs, error } = await db.from("push_subscriptions").select("*")
      .or(`last_notified_on.is.null,last_notified_on.lt.${today}`).order("endpoint").limit(200);
    if (error) throw new Error(error.message);
    if (subs.length === 0) break;

    const people = await db.from("household_members").select("user_id, household_id").in("user_id", [...new Set(subs.map((s) => s.user_id))]);
    if (people.error) throw new Error(people.error.message);
    const homes = [...new Set(people.data.map((m) => m.household_id))];
    const messages = new Map(await Promise.all(homes.map(async (id) => {
      const [tasks, assets, food] = await Promise.all([
        db.from("maintenance_tasks").select("title, next_due_on, asset_id").eq("household_id", id).lte("next_due_on", today).gte("next_due_on", addDays(today, -30)),
        db.from("assets").select("id").eq("household_id", id).not("retired_at", "is", null),
        db.from("items").select("name, expiration_date").eq("household_id", id).is("deleted_at", null).gt("quantity", 0)
          .lte("expiration_date", addDays(today, 2)).gte("expiration_date", addDays(today, -30)),
      ]);
      const retired = new Set(assets.data?.map((a) => a.id));
      return [id, { tasks: (tasks.data ?? []).filter((t) => !retired.has(t.asset_id ?? "")), food: food.data ?? [] }] as const;
    })));

    await Promise.all(subs.map(async (s) => {
      // One message a day, covering every home they belong to.
      const theirs = people.data.filter((m) => m.user_id === s.user_id).map((m) => messages.get(m.household_id)!);
      const tasks = theirs.flatMap((h) => h.tasks);
      const food = theirs.flatMap((h) => h.food);
      const message = buildReminder(tasks, food, s.last_notified_on, today);
      // Mark first: a crash then costs one reminder instead of sending repeats.
      const mark = await db.from("push_subscriptions").update({ last_notified_on: today }).eq("endpoint", s.endpoint);
      if (mark.error) throw new Error(mark.error.message);
      if (!message) return;
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(message), { TTL: 43_200 });
        sent++;
      } catch (e) {
        failed++;
        const status = (e as { statusCode?: number }).statusCode;
        // The person removed the app or turned notifications off.
        if (status === 404 || status === 410) await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
        else console.error("push failed", status);
      }
    }));
  }
  return Response.json({ sent, failed });
}
