import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient, getUser } from "@/lib/supabase/server";

const Body = z.object({ completed: z.boolean().optional(), name: z.string().min(1).max(120).optional(), quantity: z.number().min(0).max(999).optional() });

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const json = await req.json().catch(() => null);
  const parsed = Body.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });

  const update: { completed_at?: string | null; name?: string; quantity?: number } = {};
  if (parsed.data.completed !== undefined) update.completed_at = parsed.data.completed ? new Date().toISOString() : null;
  if (parsed.data.name) update.name = parsed.data.name;
  if (parsed.data.quantity !== undefined) update.quantity = parsed.data.quantity;

  const supabase = await createClient();
  const { error } = await supabase.from("shopping_list_items").update(update).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const supabase = await createClient();
  const { error } = await supabase.from("shopping_list_items").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
