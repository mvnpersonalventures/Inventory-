import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_NEXT = /^\/[^/].*$/; // must start with "/" and not be a protocol-relative URL

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const nextRaw = url.searchParams.get("next") ?? "/";
  const next = ALLOWED_NEXT.test(nextRaw) ? nextRaw : "/";

  if (!code) {
    return NextResponse.redirect(new URL("/auth/error?reason=missing_code", url.origin));
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(new URL(`/auth/error?reason=${encodeURIComponent(error.name)}`, url.origin));
  }

  // Onboarding: if user has no household yet, send them to /onboarding
  const { data: userRes } = await supabase.auth.getUser();
  if (userRes.user) {
    const { data: member } = await supabase
      .from("household_members")
      .select("household_id")
      .eq("user_id", userRes.user.id)
      .limit(1)
      .maybeSingle();
    if (!member) {
      return NextResponse.redirect(new URL("/onboarding", url.origin));
    }
  }

  return NextResponse.redirect(new URL(next, url.origin));
}
