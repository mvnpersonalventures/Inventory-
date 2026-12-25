/** USD per million tokens. Used for the household spend cap. */
const PRICING: Record<string, { input: number; output: number; cacheRead: number }> = {
  "claude-opus-5-6": { input: 4, output: 20, cacheRead: 0.2 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2 },
  "claude-opus-5": { input: 5, output: 25, cacheRead: 0.5 },
  "claude-opus-4-8": { input: 5, output: 25, cacheRead: 0.5 },
  "claude-sonnet-5-6": { input: 2, output: 10, cacheRead: 0.1 },
  "claude-sonnet-4-6": { input: 3, output: 15, cacheRead: 0.3 },
};
// A model missing from the table must not slip past the cap as free.
const UNKNOWN = { input: 10, output: 50, cacheRead: 1 };

export type TokenUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
};

/** `input_tokens` already excludes cached tokens, so the parts simply add up. */
export function estimateCostUsd(model: string, u: TokenUsage): number {
  const p = PRICING[model] ?? UNKNOWN;
  return (
    (u.input_tokens * p.input +
      u.output_tokens * p.output +
      (u.cache_read_input_tokens ?? 0) * p.cacheRead +
      (u.cache_creation_input_tokens ?? 0) * p.input * 1.25) /
    1_000_000
  );
}
