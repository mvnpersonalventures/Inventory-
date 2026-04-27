import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { serverEnv } from "@/lib/env.server";

let client: Anthropic | null = null;

export function getAnthropic(): Anthropic {
  if (!client) {
    client = new Anthropic({ apiKey: serverEnv().ANTHROPIC_API_KEY });
  }
  return client;
}

// Sonnet 4.6 published pricing (USD per 1M tokens). Update if Anthropic shifts pricing.
const PRICING = {
  "claude-sonnet-4-6": { input: 3, output: 15, cache_read: 0.3 },
  "claude-opus-4-7": { input: 15, output: 75, cache_read: 1.5 },
  "claude-haiku-4-5-20251001": { input: 1, output: 5, cache_read: 0.1 },
} as const;

export type Usage = { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number };

export function estimateCostUsd(model: string, usage: Usage): number {
  const p = (PRICING as Record<string, { input: number; output: number; cache_read: number }>)[model];
  if (!p) return 0;
  const cacheRead = usage.cache_read_input_tokens ?? 0;
  const inputBilled = Math.max(0, usage.input_tokens - cacheRead);
  return (
    (inputBilled * p.input) / 1_000_000 +
    (usage.output_tokens * p.output) / 1_000_000 +
    (cacheRead * p.cache_read) / 1_000_000
  );
}
