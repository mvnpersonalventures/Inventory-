import "server-only";

import type { User } from "@supabase/supabase-js";
import type { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCurrentHousehold, type CurrentHousehold } from "@/lib/household";

type Db = Awaited<ReturnType<typeof createClient>>;
export type Ctx = { user: User; household: CurrentHousehold; db: Db };

export function fail(error: string, status = 400): Response {
  return Response.json({ error }, { status });
}

/** Log the detail, tell the client only what it can act on. */
export function dbFail(error: { message: string; code?: string }): Response {
  console.error("db", error.code, error.message);
  if (error.code === "23505") return fail("That name is already used.", 409);
  if (error.code?.startsWith("23")) return fail("That doesn't match something in your home. Refresh and try again.", 409);
  return fail("Couldn't save. Try again.", 500);
}

/** Signed-in member of a household, or an error response. */
export async function withHousehold(handler: (ctx: Ctx) => Promise<Response>): Promise<Response> {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  if (!data.user) return fail("Sign in again.", 401);
  const household = await getCurrentHousehold();
  if (!household) return fail("Create or join a household first.", 403);
  return handler({ user: data.user, household, db });
}

export async function withBody<S extends z.ZodType>(
  req: Request,
  schema: S,
  handler: (body: z.infer<S>, ctx: Ctx) => Promise<Response>,
): Promise<Response> {
  return withHousehold(async (ctx) => {
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return fail(`Check ${issue?.path.join(".") || "the form"}: ${issue?.message ?? "invalid"}`);
    }
    return handler(parsed.data, ctx);
  });
}
