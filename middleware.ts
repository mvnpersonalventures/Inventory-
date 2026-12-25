import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const PUBLIC_PATHS = ["/sign-in", "/auth/callback", "/auth/error"];

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (PUBLIC_PATHS.includes(pathname)) return NextResponse.next();

  let res = NextResponse.next();
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll(toSet) {
        // The page rendering this request needs the refreshed session too, or
        // it would try to spend the same refresh token a second time.
        for (const c of toSet) req.cookies.set(c.name, c.value);
        res = NextResponse.next({ request: req });
        for (const c of toSet) res.cookies.set(c.name, c.value, c.options);
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  if (data.user) return res;
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  const url = new URL("/sign-in", req.url);
  if (pathname !== "/") url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  // Cron authenticates with its own secret. Static files need no session.
  matcher: ["/((?!_next/|api/auth/|api/cron/|icons/|sw\\.js|manifest\\.webmanifest|favicon).*)"],
};
