import "server-only";

import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { serverEnv } from "@/lib/env.server";

let scanLimiter: Ratelimit | null = null;
let authLimiter: Ratelimit | null = null;

function redis(): Redis | null {
  const env = serverEnv();
  if (!env.UPSTASH_REDIS_REST_URL || !env.UPSTASH_REDIS_REST_TOKEN) return null;
  return new Redis({ url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN });
}

export function getScanLimiter(): Ratelimit | null {
  if (scanLimiter) return scanLimiter;
  const r = redis();
  if (!r) return null;
  scanLimiter = new Ratelimit({
    redis: r,
    limiter: Ratelimit.slidingWindow(30, "1 h"),
    prefix: "rl:scan",
    analytics: true,
  });
  return scanLimiter;
}

export function getAuthLimiter(): Ratelimit | null {
  if (authLimiter) return authLimiter;
  const r = redis();
  if (!r) return null;
  authLimiter = new Ratelimit({
    redis: r,
    limiter: Ratelimit.slidingWindow(5, "1 h"),
    prefix: "rl:auth",
    analytics: true,
  });
  return authLimiter;
}
