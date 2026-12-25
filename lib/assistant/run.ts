import "server-only";

import type { BetaMessageParam, BetaToolResultBlockParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { getAnthropic } from "@/lib/anthropic";
import { aiBlockedReason, recordUsage } from "@/lib/ai-guard";
import type { Ctx } from "@/lib/api";
import { ASSISTANT_PROMPT } from "@/lib/assistant/prompt";
import { createToolRunner, STATUS, TOOLS, type ResolvedSuggestions } from "@/lib/assistant/tools";
import { serverEnv } from "@/lib/env.server";

export type AskEvent =
  | { type: "text"; text: string }
  | { type: "status"; text: string }
  | { type: "suggestions"; suggestions: ResolvedSuggestions }
  | { type: "error"; text: string }
  | { type: "done" };

const MAX_STEPS = 8;

/** Answer one question, looking up household records as needed. */
export async function ask(
  ctx: Ctx,
  history: BetaMessageParam[],
  today: string,
  emit: (e: AskEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const model = serverEnv().ASSISTANT_MODEL;
  const who = { householdId: ctx.household.household_id, userId: ctx.user.id };
  const runTool = createToolRunner(ctx, today, (suggestions) => emit({ type: "suggestions", suggestions }));

  // The date sits with the question, after the cached prefix.
  const last = history.at(-1)!;
  const messages: BetaMessageParam[] = [
    ...history.slice(0, -1),
    { role: "user", content: `Today is ${today}.\n\n${last.content as string}` },
  ];

  for (let step = 0; step < MAX_STEPS; step++) {
    // The caller already checked once; re-check as the loop spends.
    if (step > 0) {
      const blocked = await aiBlockedReason(who.householdId, who.userId);
      if (blocked) return emit({ type: "error", text: blocked.error });
    }
    const stream = getAnthropic().beta.messages.stream(
      {
        model,
        // If a safety check declines a harmless question, a second model answers it.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        max_tokens: 16_000,
        system: ASSISTANT_PROMPT,
        tools: TOOLS,
        // On the final step, make it answer with what it has.
        tool_choice: { type: step === MAX_STEPS - 1 ? "none" : "auto" },
        cache_control: { type: "ephemeral" },
        output_config: { effort: "medium" },
        messages,
      },
      { signal },
    );
    stream.on("text", (text) => emit({ type: "text", text }));
    const message = await stream.finalMessage();
    await recordUsage(who, message.model, message.usage);

    if (message.stop_reason === "refusal")
      return emit({ type: "error", text: "I can't help with that one. Try asking it another way." });
    if (message.stop_reason === "max_tokens")
      return emit({ type: "error", text: "That answer ran too long and was cut off. Try a narrower question." });
    // Tool calls are only complete, and safe to run, on this stop reason.
    if (message.stop_reason !== "tool_use") {
      if (message.stop_reason === "end_turn") return emit({ type: "done" });
      return emit({ type: "error", text: "That answer was cut short. Try asking again." });
    }

    messages.push({ role: "assistant", content: message.content });
    const calls = message.content.filter((b) => b.type === "tool_use");
    emit({ type: "status", text: STATUS[calls[0]!.name as keyof typeof STATUS] ?? "Working" });
    const results = await Promise.all(
      calls.map(async (c): Promise<BetaToolResultBlockParam> => ({
        type: "tool_result", tool_use_id: c.id, ...(await runTool(c.name, c.input)),
      })),
    );
    messages.push({ role: "user", content: results });
    emit({ type: "text", text: "\n\n" });
  }
  emit({ type: "done" });
}
