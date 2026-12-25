import Anthropic from "@anthropic-ai/sdk";
import { getAnthropic } from "@/lib/anthropic";
import { fail, withHousehold } from "@/lib/api";
import { aiBlockedReason, recordUsage } from "@/lib/ai-guard";
import { serverEnv } from "@/lib/env.server";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 120;
type Check = { name: string; ok: boolean; note: string };

/** For the person hosting the app. Off unless SHOW_SETUP_CHECK=1. Never returns a key or a raw error. */
export async function POST(req: Request) {
  const env = serverEnv();
  if (!env.SHOW_SETUP_CHECK) return fail("Not found.", 404);
  return withHousehold(async ({ user, household }) => {
    const admin = createAdminClient();
    const who = { householdId: household.household_id, userId: user.id };
    const checks: Check[] = [];
    const add = (name: string, ok: boolean, good: string, bad: string) => checks.push({ name, ok, note: ok ? good : bad });

    const tables = await Promise.all([
      admin.from("assets").select("id").limit(1), admin.from("area_photos").select("position").limit(1),
      admin.from("shopping_list_items").select("stocked_at").limit(1), admin.from("home_notes").select("id").limit(1),
    ]);
    const behind = tables.findIndex((t) => t.error);
    add("Database", behind < 0, "Up to date.", `Run supabase/migrations/000${behind + 2}_*.sql and any after it.`);
    const { data: buckets } = await admin.storage.listBuckets();
    const missing = ["home-photos", "scan-photos"].filter((b) => !buckets?.some((x) => x.id === b && !x.public));
    add("Photo storage", missing.length === 0, "Both buckets exist and are private.", `Missing, or not private: ${missing.join(", ")}.`);

    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    add("App address", new URL(env.NEXT_PUBLIC_APP_URL).host === host, "Invite links point here.", `NEXT_PUBLIC_APP_URL should be https://${host}. Invite links are wrong until then.`);
    add("Reminders", Boolean(env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT), "Push keys are set.", "Add the three VAPID variables.");
    add("Daily jobs", Boolean(env.CRON_SECRET), "Secret is set.", "Add CRON_SECRET, or reminders and photo cleanup never run.");

    // One short real answer from each model: a key can be valid without access to a model.
    const blocked = await aiBlockedReason(who.householdId, who.userId);
    const uses = [["Building the house", env.HOUSE_MODEL], ["Shelf scans", env.ANTHROPIC_MODEL], ["Ask", env.ASSISTANT_MODEL]] as const;
    for (const model of new Set(uses.map(([, m]) => m))) {
      const name = `Claude: ${uses.filter(([, m]) => m === model).map(([n]) => n).join(", ")}`;
      if (blocked) { add(name, false, "", blocked.error); continue; }
      try {
        const message = await getAnthropic().messages.create({ model, max_tokens: 1000, messages: [{ role: "user", content: "Reply with the word ready." }] });
        await recordUsage(who, message.model, message.usage);
        add(name, true, `${model} answered.`, "");
      } catch (e) {
        console.error("setup check", model, e);
        const status = e instanceof Anthropic.APIError ? e.status : undefined;
        add(name, false, "", status === 401 ? "ANTHROPIC_API_KEY was refused." : status === 404 || status === 403 ? `This key can't use ${model}.`
          : status === 400 ? `${model} refused the request. Check the account's credit balance and data retention setting.` : status === 429 ? "Rate limited. Try again in a minute." : "No answer. See the server log.");
      }
    }
    return Response.json({ checks });
  });
}
