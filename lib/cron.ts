import "server-only";

import { timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/env.server";

/** True for Vercel Cron, which sends CRON_SECRET as a bearer token. */
export function isCron(req: Request): boolean {
  const secret = serverEnv().CRON_SECRET;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  return Boolean(secret) && given.length === wanted.length && timingSafeEqual(given, wanted);
}
