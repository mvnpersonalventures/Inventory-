import Anthropic from "@anthropic-ai/sdk";
import { aiBlockedReason, recordUsage } from "@/lib/ai-guard";
import { dbFail, fail, withBody } from "@/lib/api";
import { serverEnv } from "@/lib/env.server";
import { fetchPhotosForScan } from "@/lib/scan/photo-fetch";
import { runScan, ScanError } from "@/lib/scan/run";
import { ScanRequest } from "@/lib/schemas/api";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;

export async function POST(req: Request) {
  return withBody(req, ScanRequest, async ({ area_id, photo_paths }, { db, household, user }) => {
    const householdId = household.household_id;
    if (!photo_paths.every((p) => p.startsWith(`${householdId}/`))) return fail("Those photos aren't yours.", 403);
    const blocked = await aiBlockedReason(householdId, user.id);
    if (blocked) return fail(blocked.error, blocked.status);

    const { data: area } = await db.from("areas").select("id").eq("id", area_id).eq("household_id", householdId).maybeSingle();
    if (!area) return fail("That room no longer exists.", 404);

    const { data: scan, error } = await db.from("scans")
      .insert({ household_id: householdId, area_id, created_by: user.id, model: serverEnv().ANTHROPIC_MODEL, status: "pending" })
      .select("id").single();
    if (error) return dbFail(error);

    // Service role from here: members can't write scan costs or raw output.
    const admin = createAdminClient();
    try {
      const images = await fetchPhotosForScan(householdId, photo_paths);
      const { items, raw } = await runScan(images, async (model, usage) => {
        const cost_usd = await recordUsage({ householdId, userId: user.id, scanId: scan.id }, model, usage);
        await admin.from("scans").update({ prompt_tokens: usage.input_tokens, completion_tokens: usage.output_tokens, cost_usd }).eq("id", scan.id);
      });
      await admin.from("scan_photos").insert(photo_paths.map((p) => ({ scan_id: scan.id, storage_path: p })));
      await admin.from("scans").update({ raw_response: raw }).eq("id", scan.id);
      if (items.length === 0) throw new ScanError("Couldn't spot any items. Try a closer, brighter photo.");

      const saved = await admin.from("scan_detections").insert(items.map((d) => ({
        scan_id: scan.id, name: d.name, brand: d.brand ?? null, quantity: d.quantity, unit: d.unit,
        expiration_date: d.expiration_date ?? null, category_guess: d.category_guess ?? null,
        confidence: d.confidence, evidence: d.evidence ?? null,
      }))).select("id, name, brand, quantity, unit, expiration_date, category_guess, confidence, evidence");
      if (saved.error) throw new Error(saved.error.message);
      return Response.json({ scan_id: scan.id, detections: saved.data });
    } catch (e) {
      await admin.from("scans").update({ status: "discarded" }).eq("id", scan.id);
      if (e instanceof ScanError) return fail(e.message, 422);
      console.error("scan failed", e);
      const busy = e instanceof Anthropic.RateLimitError || (e instanceof Anthropic.APIError && e.status === 529);
      return fail(busy ? "Photo recognition is busy. Try again in a minute." : "The scan failed. Try again.", 502);
    }
  });
}
