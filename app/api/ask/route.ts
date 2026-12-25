import Anthropic from "@anthropic-ai/sdk";
import { fail, withBody } from "@/lib/api";
import { aiBlockedReason } from "@/lib/ai-guard";
import { ask, type AskEvent } from "@/lib/assistant/run";
import { AskRequest } from "@/lib/schemas/home";
import { today } from "@/lib/today";

export const maxDuration = 300;

/** Streams newline-delimited JSON events; see AskEvent. */
export async function POST(req: Request) {
  return withBody(req, AskRequest, async ({ messages }, ctx) => {
    const blocked = await aiBlockedReason(ctx.household.household_id, ctx.user.id);
    if (blocked) return fail(blocked.error, blocked.status);
    const date = await today();
    const abort = new AbortController();
    const encoder = new TextEncoder();

    const body = new ReadableStream({
      async start(controller) {
        const emit = (e: AskEvent) => {
          if (!abort.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        };
        try {
          await ask(ctx, messages, date, emit, abort.signal);
        } catch (e) {
          if (abort.signal.aborted) return;
          console.error("ask failed", e);
          const busy = e instanceof Anthropic.RateLimitError || (e instanceof Anthropic.APIError && e.status === 529);
          emit({ type: "error", text: busy ? "The assistant is busy right now. Try again in a minute." : "Something went wrong while answering. Try again." });
        }
        if (!abort.signal.aborted) controller.close();
      },
      // Leaving the page stops the model, and the spending.
      cancel: () => abort.abort(),
    });
    return new Response(body, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
  });
}
