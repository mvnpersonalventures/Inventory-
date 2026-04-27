import "server-only";

import { getAnthropic, estimateCostUsd } from "@/lib/anthropic";
import { SCAN_SYSTEM_PROMPT } from "@/lib/prompts/scan-system";
import { recordItemsToolSchema, RecordItemsInput } from "@/lib/schemas/detection";
import { serverEnv } from "@/lib/env.server";

export type ScanImage = { mediaType: "image/jpeg" | "image/png" | "image/webp"; base64: string };

export interface ScanResult {
  detections: RecordItemsInput["items"];
  usage: { prompt_tokens: number; completion_tokens: number; cache_read_tokens: number };
  cost_usd: number;
  model: string;
  raw: unknown;
}

/**
 * Sends images to Claude Sonnet 4.6 and returns structured detections.
 * Uses prompt caching on the system prompt + tool schema to cut costs.
 */
export async function runScan(images: ScanImage[]): Promise<ScanResult> {
  const env = serverEnv();
  const model = env.ANTHROPIC_MODEL;
  const anthropic = getAnthropic();

  if (images.length === 0) throw new Error("No images");
  if (images.length > 8) throw new Error("Too many images for one scan call (max 8)");

  const response = await anthropic.messages.create({
    model,
    max_tokens: 2000,
    system: [
      {
        type: "text",
        text: SCAN_SYSTEM_PROMPT,
        cache_control: { type: "ephemeral" },
      },
    ],
    tools: [
      {
        name: "record_items",
        description: "Record the items detected in the photos.",
        input_schema: recordItemsToolSchema,
      },
    ],
    tool_choice: { type: "tool", name: "record_items" },
    messages: [
      {
        role: "user",
        content: [
          ...images.map((img) => ({
            type: "image" as const,
            source: { type: "base64" as const, media_type: img.mediaType, data: img.base64 },
          })),
          {
            type: "text" as const,
            text: "Inventory the items visible in these photos. Use the record_items tool.",
          },
        ],
      },
    ],
  });

  const toolUse = response.content.find((c) => c.type === "tool_use");
  if (!toolUse || toolUse.type !== "tool_use") {
    throw new Error("Model did not call the record_items tool");
  }

  const parsed = RecordItemsInput.safeParse(toolUse.input);
  if (!parsed.success) {
    throw new Error("Tool output failed schema validation: " + parsed.error.message);
  }

  const usage = response.usage;
  const cost = estimateCostUsd(model, {
    input_tokens: usage.input_tokens,
    output_tokens: usage.output_tokens,
    cache_read_input_tokens: usage.cache_read_input_tokens ?? 0,
  });

  return {
    detections: parsed.data.items,
    usage: {
      prompt_tokens: usage.input_tokens,
      completion_tokens: usage.output_tokens,
      cache_read_tokens: usage.cache_read_input_tokens ?? 0,
    },
    cost_usd: cost,
    model,
    raw: { id: response.id, stop_reason: response.stop_reason },
  };
}
