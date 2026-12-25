import { dbFail, fail, withBody } from "@/lib/api";
import { findMergeTarget } from "@/lib/items/merge";
import { AcceptDetectionsRequest } from "@/lib/schemas/api";
import { today } from "@/lib/today";

export async function POST(req: Request) {
  return withBody(req, AcceptDetectionsRequest, async ({ scan_id, decisions, mode }, { db, household, user }) => {
    // Claiming the scan first makes a double tap harmless.
    const { data: scan, error } = await db.from("scans")
      .update({ status: "reviewed", reviewed_at: new Date().toISOString() })
      .eq("id", scan_id).eq("household_id", household.household_id).eq("status", "pending")
      .select("area_id").maybeSingle();
    if (error) return dbFail(error);
    if (!scan) return fail("This scan was already saved.", 409);

    const [found, stock] = await Promise.all([
      db.from("scan_detections").select("id, name, brand, quantity, unit, expiration_date").eq("scan_id", scan_id),
      db.from("items").select("id, name, brand, area_id, quantity, expiration_date").eq("area_id", scan.area_id).is("deleted_at", null),
    ]);
    if (found.error ?? stock.error) {
      await db.from("scans").update({ status: "pending", reviewed_at: null }).eq("id", scan_id);
      return dbFail((found.error ?? stock.error)!);
    }
    const byId = new Map(found.data!.map((d) => [d.id, d]));
    const items = [...stock.data!];
    const seen = new Set<string>();
    const purchased_at = mode === "add" ? await today() : null;
    let failed = 0;

    for (const dec of decisions) {
      const d = byId.get(dec.detection_id);
      if (!d) continue;
      if (!dec.accepted) {
        await db.from("scan_detections").update({ accepted: false }).eq("id", d.id);
        continue;
      }
      const name = dec.name ?? d.name;
      const brand = dec.brand !== undefined ? dec.brand : d.brand;
      const quantity = dec.quantity ?? d.quantity;
      // A photo that doesn't show the date must not erase one we already know.
      const expires = dec.expiration_date !== undefined ? dec.expiration_date : d.expiration_date;

      const target = items.find((i) => i.id === findMergeTarget({ name, brand }, items, scan.area_id));
      let itemId = target?.id;
      if (target) {
        // Two sightings of one product within a scan always add up.
        target.quantity = mode === "add" || seen.has(target.id) ? target.quantity + quantity : quantity;
        target.expiration_date = expires ?? target.expiration_date;
        const { error: e } = await db.from("items")
          .update({ quantity: target.quantity, expiration_date: target.expiration_date }).eq("id", target.id);
        if (e) { failed++; continue; }
      } else {
        const { data, error: e } = await db.from("items").insert({
          household_id: household.household_id, area_id: scan.area_id, name, brand, quantity,
          unit: dec.unit ?? d.unit, expiration_date: expires, purchased_at, created_by: user.id,
        }).select("id, name, brand, area_id, quantity, expiration_date").single();
        if (e) { failed++; continue; }
        items.push(data);
        itemId = data.id;
      }
      seen.add(itemId!);
      await db.from("scan_detections").update({ accepted: true, item_id: itemId! }).eq("id", d.id);
    }
    return failed ? fail(`${failed} items couldn't be saved. The rest were.`, 500) : Response.json({ saved: seen.size });
  });
}
