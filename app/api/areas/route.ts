import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient, getUser } from "@/lib/supabase/server";
import { requireHousehold } from "@/lib/household";

const Body = z.object({
  name: z.string().min(1).max(40),
  icon: z.string().max(40).default("box"),
  color: z.string().max(20).default("slate"),
});

export async function POST(req: NextRequest) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const json = await req.json().catch(() => null);
  const parsed = Body.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });

  const household = await requireHousehold();
  const supabase = await createClient();
  const { data: maxRow } = await supabase
    .from("areas")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const nextSort = (maxRow?.sort_order ?? 0) + 10;

  const { data, error } = await supabase
    .from("areas")
    .insert({
      household_id: household.household_id,
      name: parsed.data.name,
      icon: parsed.data.icon,
      color: parsed.data.color,
      sort_order: nextSort,
      is_default: false,
    })
    .select("id, name, icon, color, sort_order, is_default")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
