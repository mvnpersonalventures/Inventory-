import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient, getUser } from "@/lib/supabase/server";

const Body = z.object({ name: z.string().min(1).max(80) });

export async function POST(req: NextRequest) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const json = await req.json().catch(() => null);
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body", issues: parsed.error.flatten() }, { status: 400 });
  }

  const supabase = await createClient();

  // Reject if already a member of any household.
  const { data: existing } = await supabase
    .from("household_members")
    .select("household_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (existing) {
    return NextResponse.json({ error: "Already a household member" }, { status: 409 });
  }

  // Insert is allowed by RLS only when created_by = auth.uid(). Trigger seeds
  // areas + adds the creator as 'owner'.
  const { data, error } = await supabase
    .from("households")
    .insert({ name: parsed.data.name, created_by: user.id })
    .select("id")
    .single();
  if (error || !data) {
    return NextResponse.json({ error: error?.message ?? "Insert failed" }, { status: 500 });
  }
  return NextResponse.json({ id: data.id }, { status: 201 });
}
