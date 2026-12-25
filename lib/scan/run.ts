import "server-only";

import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type Anthropic from "@anthropic-ai/sdk";
import { getAnthropic } from "@/lib/anthropic";
import { serverEnv } from "@/lib/env.server";
import type { TokenUsage } from "@/lib/pricing";
import { SCAN_SYSTEM_PROMPT } from "@/lib/prompts/scan-system";
import { RecordItemsInput } from "@/lib/schemas/detection";

export type ScanImage = { mediaType: "image/jpeg" | "image/png" | "image/webp"; base64: string };

/** A failure whose message is safe and useful to show. */
export class ScanError extends Error {}

/**
 * Photos in, list of items out. Usage is reported before the output is
 * checked, so a response we can't use still counts toward the spend cap.
 */
export async function runScan(
  images: ScanImage[],
  onUsage: (model: string, usage: TokenUsage) => Promise<unknown>,
): Promise<{ items: RecordItemsInput["items"]; raw: { id: string; stop_reason: string | null } }> {
  const model = serverEnv().ANTHROPIC_MODEL;
  const message = await getAnthropic().messages.create({
    model,
    max_tokens: 16_000,
    system: SCAN_SYSTEM_PROMPT,
    output_config: { format: zodOutputFormat(RecordItemsInput) },
    messages: [{
      role: "user",
      content: [
        ...images.map((img): Anthropic.ImageBlockParam => ({
          type: "image", source: { type: "base64", media_type: img.mediaType, data: img.base64 },
        })),
        { type: "text", text: "List the items visible in these photos." },
      ],
    }],
  });
  await onUsage(model, message.usage);

  if (message.stop_reason === "max_tokens") throw new ScanError("Too many items for one scan. Try fewer photos at a time.");
  const text = message.content.find((b) => b.type === "text")?.text;
  let json: unknown;
  try { json = JSON.parse(text ?? ""); } catch { /* handled below */ }
  const parsed = RecordItemsInput.safeParse(json);
  if (message.stop_reason !== "end_turn" || !parsed.success) {
    console.error("scan output unusable", message.stop_reason, parsed.error?.message);
    throw new ScanError("Couldn't read those photos. Try again with better light or a closer shot.");
  }
  return { items: parsed.data.items, raw: { id: message.id, stop_reason: message.stop_reason } };
}
