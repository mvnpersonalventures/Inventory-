import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { createClient, getUser } from "@/lib/supabase/server";
import { requireHousehold } from "@/lib/household";
import { serverEnv } from "@/lib/env.server";

const Body = z.object({ email: z.string().email() });

export async function POST(req: NextRequest) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const json = await req.json().catch(() => null);
  const parsed = Body.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid email" }, { status: 400 });

  const household = await requireHousehold();
  if (household.role !== "owner") {
    return NextResponse.json({ error: "Only owners can invite" }, { status: 403 });
  }

  const supabase = await createClient();
  const token = randomBytes(32).toString("hex");
  const { data, error } = await supabase
    .from("household_invites")
    .insert({
      household_id: household.household_id,
      email: parsed.data.email.toLowerCase(),
      token,
      invited_by: user.id,
    })
    .select("id, token")
    .single();
  if (error || !data) return NextResponse.json({ error: error?.message ?? "Failed" }, { status: 500 });

  const url = `${serverEnv().NEXT_PUBLIC_APP_URL}/join?token=${data.token}`;
  return NextResponse.json({ id: data.id, url });
}
