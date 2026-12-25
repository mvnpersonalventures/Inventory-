"use client";

import { useRouter } from "next/navigation";
import { ArrowUp } from "lucide-react";
import { PENDING_KEY } from "@/components/ask/AskChat";

/** Hands the question over in storage, not the URL, so a link can't spend AI budget. */
export function AskBox() {
  const router = useRouter();
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = (new FormData(e.currentTarget).get("q") as string).trim();
    if (q) sessionStorage.setItem(PENDING_KEY, q);
    router.push("/ask");
  }
  return (
    <form onSubmit={submit} className="relative">
      <input name="q" className="input rounded-full pl-5 pr-14 min-h-14" maxLength={2000} placeholder="I have 2 hours Saturday. What should I fix?" aria-label="Ask about your home" autoComplete="off" />
      <button className="absolute right-1.5 top-1.5 grid size-11 place-items-center rounded-full bg-accent text-on-accent" aria-label="Ask"><ArrowUp size={20} /></button>
    </form>
  );
}
