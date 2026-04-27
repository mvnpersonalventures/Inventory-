import { NextResponse, type NextRequest } from "next/server";
import { createClient, getUser } from "@/lib/supabase/server";
import { AcceptDetectionsRequest } from "@/lib/schemas/api";
import { requireHousehold } from "@/lib/household";
import { findMergeTarget } from "@/lib/items/merge";

export async function POST(req: NextRequest) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const json = await req.json().catch(() => null);
  const parsed = AcceptDetectionsRequest.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body", issues: parsed.error.flatten() }, { status: 400 });
  }
  const { scan_id, decisions } = parsed.data;

  const household = await requireHousehold();
  const supabase = await createClient();

  const { data: scan } = await supabase
    .from("scans")
    .select("id, household_id, area_id")
    .eq("id", scan_id)
    .maybeSingle();
  if (!scan || scan.household_id !== household.household_id) {
    return NextResponse.json({ error: "Scan not found" }, { status: 404 });
  }

  // Pull existing items in this area for fuzzy merge.
  const { data: existing } = await supabase
    .from("items")
    .select("id, name, brand, area_id, quantity")
    .eq("area_id", scan.area_id)
    .is("deleted_at", null);

  const detectionIds = decisions.map((d) => d.detection_id);
  const { data: detections } = await supabase
    .from("scan_detections")
    .select("id, name, brand, quantity, unit, expiration_date, category_guess")
    .in("id", detectionIds)
    .eq("scan_id", scan_id);

  const detById = new Map((detections ?? []).map((d) => [d.id, d]));
  const created: string[] = [];
  const merged: string[] = [];

  for (const dec of decisions) {
    if (!dec.accepted) continue;
    const detection = detById.get(dec.detection_id);
    if (!detection) continue;

    const name = dec.name ?? detection.name;
    const brand = dec.brand !== undefined ? dec.brand : detection.brand;
    const quantity = dec.quantity ?? detection.quantity;
    const unit = dec.unit ?? detection.unit;
    const expirationDate = dec.expiration_date !== undefined ? dec.expiration_date : detection.expiration_date;

    const mergeTarget = findMergeTarget({ name, brand }, existing ?? [], scan.area_id);

    if (mergeTarget) {
      // increment quantity on existing item
      const target = (existing ?? []).find((e) => e.id === mergeTarget);
      const newQty = (target?.quantity ?? 0) + quantity;
      await supabase
        .from("items")
        .update({
          quantity: newQty,
          expiration_date: expirationDate ?? null,
        })
        .eq("id", mergeTarget);
      await supabase.from("scan_detections").update({ accepted: true, item_id: mergeTarget }).eq("id", dec.detection_id);
      merged.push(mergeTarget);
    } else {
      const { data: inserted } = await supabase
        .from("items")
        .insert({
          household_id: household.household_id,
          area_id: scan.area_id,
          name,
          brand: brand ?? null,
          quantity,
          unit,
          expiration_date: expirationDate ?? null,
          purchased_at: new Date().toISOString().slice(0, 10),
          created_by: user.id,
        })
        .select("id")
        .single();
      if (inserted) {
        await supabase.from("scan_detections").update({ accepted: true, item_id: inserted.id }).eq("id", dec.detection_id);
        created.push(inserted.id);
      }
    }
  }

  // Mark rejected detections
  const rejected = decisions.filter((d) => !d.accepted).map((d) => d.detection_id);
  if (rejected.length) {
    await supabase.from("scan_detections").update({ accepted: false }).in("id", rejected);
  }

  await supabase
    .from("scans")
    .update({ status: "reviewed", reviewed_at: new Date().toISOString() })
    .eq("id", scan_id);

  return NextResponse.json({ created, merged, rejected });
}
