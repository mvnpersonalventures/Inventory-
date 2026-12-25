"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, Square } from "lucide-react";
import { Answer } from "@/components/ask/Answer";
import { SuggestionCard } from "@/components/ask/SuggestionCard";
import type { AskEvent } from "@/lib/assistant/run";
import type { ResolvedSuggestions } from "@/lib/assistant/tools";
import { messageOf } from "@/lib/client";

export const PENDING_KEY = "ask-pending";
const HISTORY_KEY = "ask-history";
type Turn = { question: string; answer: string; suggestions: ResolvedSuggestions[]; error: string | null };

const EXAMPLES = [
  "I'm planning a BBQ for 10. What do I need to buy?",
  "I have $10K for a renovation. Where should I focus?",
  "I have 2 hours next weekend. What should I work on?",
  "What is most likely to break this year?",
];

export function AskChat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const abort = useRef<AbortController | null>(null);
  const started = useRef(false);
  const end = useRef<HTMLDivElement>(null);

  const ask = useCallback(async (question: string, past: Turn[]) => {
    const controller = new AbortController();
    abort.current = controller;
    setText("");
    setBusy(true);
    setStatus("Thinking");
    setTurns([...past, { question, answer: "", suggestions: [], error: null }]);
    const patch = (fn: (t: Turn) => Turn) => setTurns((all) => all.map((t, i) => (i === all.length - 1 ? fn(t) : t)));
    // Recent finished turns only: enough for follow-ups, bounded in cost.
    const history = past.filter((t) => t.answer.trim() && !t.error).slice(-5)
      .flatMap((t) => [{ role: "user", content: t.question }, { role: "assistant", content: t.answer.trim().slice(0, 8000) }]);
    try {
      const res = await fetch("/api/ask", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ messages: [...history, { role: "user", content: question }] }),
      });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error ?? "Something went wrong. Try again.");
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let finished = false;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop()!;
        for (const line of lines) {
          if (!line) continue;
          const e = JSON.parse(line) as AskEvent;
          if (e.type === "text") { if (e.text.trim()) setStatus(null); patch((t) => ({ ...t, answer: t.answer + e.text })); }
          else if (e.type === "status") setStatus(e.text);
          else if (e.type === "suggestions") patch((t) => ({ ...t, suggestions: [...t.suggestions, e.suggestions] }));
          else { finished = true; if (e.type === "error") patch((t) => ({ ...t, error: e.text })); }
        }
      }
      if (!finished) throw new Error("The connection dropped before the answer finished.");
    } catch (e) {
      const message = controller.signal.aborted ? "Stopped." : e instanceof TypeError ? "You're offline. Asking needs a connection." : messageOf(e);
      patch((t) => ({ ...t, error: message }));
    } finally {
      setStatus(null);
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let past: Turn[] = [];
    try { past = JSON.parse(sessionStorage.getItem(HISTORY_KEY) ?? "[]"); } catch { /* start fresh */ }
    const pending = sessionStorage.getItem(PENDING_KEY);
    sessionStorage.removeItem(PENDING_KEY);
    if (pending) void ask(pending, past);
    else setTurns(past);
  }, [ask]);

  useEffect(() => {
    if (started.current && !busy && turns.length) sessionStorage.setItem(HISTORY_KEY, JSON.stringify(turns.slice(-10)));
  }, [turns, busy]);
  const count = turns.length;
  useEffect(() => { if (count) end.current?.scrollIntoView({ block: "end" }); }, [count, status]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (text.trim() && !busy) void ask(text.trim(), turns);
  }

  return (
    <div className="flex min-h-[calc(100dvh-9rem)] flex-col">
      <header className="flex items-center justify-between">
        <h1>Ask</h1>
        {count > 0 && !busy && <button type="button" className="text-accent font-medium p-2 -m-2" onClick={() => { setTurns([]); sessionStorage.removeItem(HISTORY_KEY); }}>New question</button>}
      </header>
      <div className="flex-1 py-5 space-y-7">
        {count === 0 && (
          <div className="space-y-3">
            <p className="text-muted">Answers use your own rooms, appliances, to-dos and inventory.</p>
            {EXAMPLES.map((q) => <button key={q} type="button" className="card w-full text-left font-medium hover:border-accent" onClick={() => ask(q, turns)}>{q}</button>)}
          </div>
        )}
        {turns.map((t, i) => (
          <article key={i} className="space-y-3">
            <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-on-accent whitespace-pre-wrap">{t.question}</p>
            {t.answer.trim() && <Answer text={t.answer} />}
            {t.suggestions.map((s, j) => <SuggestionCard key={j} suggestions={s} />)}
            {t.error && <p role="alert" className="text-danger">{t.error}</p>}
            {i === count - 1 && status && <p role="status" className="text-muted animate-pulse">{status}…</p>}
          </article>
        ))}
        <div ref={end} className="h-24" />
      </div>
      <form onSubmit={submit} className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] mx-auto max-w-2xl px-4">
        <div className="relative">
          <input className="input rounded-full pl-5 pr-14 min-h-14 shadow-lg" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="Ask about your home" aria-label="Ask about your home" autoComplete="off" enterKeyHint="send" />
          {busy
            ? <button type="button" onClick={() => abort.current?.abort()} className="absolute right-1.5 top-1.5 grid size-11 place-items-center rounded-full bg-fg text-bg" aria-label="Stop"><Square size={16} fill="currentColor" /></button>
            : <button className="absolute right-1.5 top-1.5 grid size-11 place-items-center rounded-full bg-accent text-on-accent" aria-label="Ask"><ArrowUp size={20} /></button>}
        </div>
      </form>
    </div>
  );
}
