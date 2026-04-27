import { NextResponse, type NextRequest } from "next/server";
import { createClient, getUser } from "@/lib/supabase/server";
import { NewItemRequest } from "@/lib/schemas/api";
import { requireHousehold } from "@/lib/household";

export async function POST(req: NextRequest) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const json = await req.json().catch(() => null);
  const parsed = NewItemRequest.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body", issues: parsed.error.flatten() }, { status: 400 });
  }

  const household = await requireHousehold();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("items")
    .insert({
      household_id: household.household_id,
      area_id: parsed.data.area_id,
      name: parsed.data.name,
      brand: parsed.data.brand ?? null,
      quantity: parsed.data.quantity ?? 1,
      unit: parsed.data.unit ?? "count",
      expiration_date: parsed.data.expiration_date ?? null,
      purchased_at: parsed.data.purchased_at ?? null,
      low_stock_threshold: parsed.data.low_stock_threshold ?? null,
      notes: parsed.data.notes ?? null,
      category_id: parsed.data.category_id ?? null,
      created_by: user.id,
    })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
