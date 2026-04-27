import { NextResponse, type NextRequest } from "next/server";
import { createClient, getUser } from "@/lib/supabase/server";
import { ShoppingListItemMutation } from "@/lib/schemas/api";
import { requireHousehold } from "@/lib/household";

export async function POST(req: NextRequest) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const json = await req.json().catch(() => null);
  const parsed = ShoppingListItemMutation.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body", issues: parsed.error.flatten() }, { status: 400 });
  }

  const household = await requireHousehold();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shopping_list_items")
    .insert({
      household_id: household.household_id,
      name: parsed.data.name,
      quantity: parsed.data.quantity,
      unit: parsed.data.unit,
      linked_item_id: parsed.data.linked_item_id ?? null,
      added_by: user.id,
    })
    .select("id, name, quantity, unit, completed_at")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
