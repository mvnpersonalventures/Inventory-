import { NextResponse, type NextRequest } from "next/server";
import { createClient, getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ScanRequest } from "@/lib/schemas/api";
import { requireHousehold } from "@/lib/household";
import { getScanLimiter } from "@/lib/ratelimit";
import { checkSpendCap } from "@/lib/spend-cap";
import { fetchPhotosForScan } from "@/lib/scan/photo-fetch";
import { runScan } from "@/lib/scan/run";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const json = await req.json().catch(() => null);
  const parsed = ScanRequest.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body", issues: parsed.error.flatten() }, { status: 400 });
  }
  const { area_id, photo_paths } = parsed.data;

  const household = await requireHousehold();

  // Per-user rate limit
  const limiter = getScanLimiter();
  if (limiter) {
    const rl = await limiter.limit(`u:${user.id}`);
    if (!rl.success) {
      return NextResponse.json(
        { error: "Rate limit exceeded", retry_after_ms: rl.reset - Date.now() },
        { status: 429, headers: { "Retry-After": String(Math.ceil((rl.reset - Date.now()) / 1000)) } },
      );
    }
  }

  // Monthly spend cap
  const cap = await checkSpendCap(household.household_id);
  if (!cap.ok) {
    return NextResponse.json(
      { error: "Monthly AI spend cap reached", spent: cap.spent, cap: cap.cap },
      { status: 402 },
    );
  }

  // Verify the area belongs to this household (defense in depth)
  const supabase = await createClient();
  const { data: area } = await supabase.from("areas").select("id, household_id").eq("id", area_id).maybeSingle();
  if (!area || area.household_id !== household.household_id) {
    return NextResponse.json({ error: "Area not found" }, { status: 404 });
  }

  // Create scan row first so detections have a parent.
  const { data: scanRow, error: scanErr } = await supabase
    .from("scans")
    .insert({
      household_id: household.household_id,
      area_id,
      created_by: user.id,
      model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-6",
      status: "pending",
    })
    .select("id")
    .single();
  if (scanErr || !scanRow) {
    return NextResponse.json({ error: scanErr?.message ?? "Failed to create scan" }, { status: 500 });
  }

  try {
    const images = await fetchPhotosForScan(household.household_id, photo_paths);
    const result = await runScan(images);

    // persist photos + detections + usage via service role (bypasses RLS but
    // we have already verified household membership).
    const admin = createAdminClient();
    await admin
      .from("scan_photos")
      .insert(photo_paths.map((p) => ({ scan_id: scanRow.id, storage_path: p })));

    const detRows = result.detections.map((d) => ({
      scan_id: scanRow.id,
      name: d.name,
      brand: d.brand ?? null,
      quantity: d.quantity,
      unit: d.unit,
      expiration_date: d.expiration_date ?? null,
      category_guess: d.category_guess ?? null,
      confidence: d.confidence,
      evidence: d.evidence ?? null,
    }));
    const { data: insertedDetections } = await admin
      .from("scan_detections")
      .insert(detRows)
      .select("id, name, brand, quantity, unit, expiration_date, category_guess, confidence, evidence");

    await admin.from("scans").update({
      prompt_tokens: result.usage.prompt_tokens,
      completion_tokens: result.usage.completion_tokens,
      cache_read_tokens: result.usage.cache_read_tokens,
      cost_usd: result.cost_usd,
      raw_response: result.raw as never,
    }).eq("id", scanRow.id);

    await admin.from("usage_ledger").insert({
      household_id: household.household_id,
      user_id: user.id,
      scan_id: scanRow.id,
      model: result.model,
      prompt_tokens: result.usage.prompt_tokens,
      completion_tokens: result.usage.completion_tokens,
      cache_read_tokens: result.usage.cache_read_tokens,
      cost_usd: result.cost_usd,
    });

    return NextResponse.json({
      scan_id: scanRow.id,
      detections: insertedDetections ?? [],
      cost_usd: result.cost_usd,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Scan failed";
    // mark the scan as discarded so it doesn't show up in "pending"
    await supabase.from("scans").update({ status: "discarded" }).eq("id", scanRow.id);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
