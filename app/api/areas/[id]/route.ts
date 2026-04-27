import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient, getUser } from "@/lib/supabase/server";

const Body = z.object({
  name: z.string().min(1).max(40).optional(),
  icon: z.string().max(40).optional(),
  color: z.string().max(20).optional(),
  sort_order: z.number().int().min(0).max(10000).optional(),
});

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const json = await req.json().catch(() => null);
  const parsed = Body.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });

  const supabase = await createClient();
  const { error } = await supabase.from("areas").update(parsed.data).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const supabase = await createClient();
  // is_default areas should not be deletable from the API
  const { data: area } = await supabase.from("areas").select("is_default").eq("id", id).maybeSingle();
  if (!area) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (area.is_default) return NextResponse.json({ error: "Cannot delete default area" }, { status: 400 });

  const { error } = await supabase.from("areas").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
