import "server-only";

import { z } from "zod";

const optional = z.string().min(1).optional().or(z.literal("").transform(() => undefined));

const ServerEnv = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  // Optional so the app runs without AI; scan and Ask explain what is missing.
  ANTHROPIC_API_KEY: optional,
  /** Photo recognition. */
  ANTHROPIC_MODEL: z.string().default("claude-sonnet-4-6"),
  /** Builds the house from photos and plans. Positions are only exact on Claude 4.7 or later. */
  HOUSE_MODEL: z.string().default("claude-opus-5-6"),
  /** The Ask assistant. */
  ASSISTANT_MODEL: z.string().default("claude-opus-5-6"),
  MONTHLY_SPEND_CAP_USD: z.coerce.number().default(25),
  AI_CALLS_PER_HOUR: z.coerce.number().int().default(60),
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: optional,
  VAPID_PRIVATE_KEY: optional,
  VAPID_SUBJECT: optional,
  CRON_SECRET: optional,
  /** Shows Settings > Setup check to signed-in people. For the host, while setting up. */
  SHOW_SETUP_CHECK: z.string().optional().transform((v) => v === "1"),
});

export function serverEnv() {
  return ServerEnv.parse(process.env);
}
