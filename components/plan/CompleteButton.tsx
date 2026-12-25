"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { toast } from "@/components/ui/Toast";
import { api, messageOf } from "@/lib/client";
import type { WorkItem } from "@/lib/home/planner";

/** Round tick that completes a maintenance task or project. */
export function CompleteButton({ work, today }: { work: Pick<WorkItem, "id" | "source" | "title" | "part" | "status">; today: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  async function undo() {
    try {
      if (work.source === "maintenance") await api(`/api/maintenance/${work.id}/undo`, "POST");
      else await api(`/api/projects/${work.id}`, "PATCH", { status: work.status ?? "planned" });
      setState("idle");
      router.refresh();
    } catch (e) { toast(messageOf(e)); }
  }
  async function complete() {
    setState("busy");
    try {
      if (work.source === "maintenance") await api(`/api/maintenance/${work.id}/complete`, "POST", { done_on: today });
      else await api(`/api/projects/${work.id}`, "PATCH", { status: "done" });
      setState("done");
      toast(work.part === "have" ? "Done. One part used from your inventory." : "Done.", { label: "Undo", run: () => void undo() });
      router.refresh();
    } catch (e) {
      alert(messageOf(e));
      setState("idle");
    }
  }
  return (
    <button type="button" onClick={complete} disabled={state !== "idle"} aria-label={`Mark done: ${work.title}`}
      className="group -m-2 p-2 shrink-0">
      <span className={`grid size-7 place-items-center rounded-full border-2 transition ${state === "idle" ? "border-border text-transparent group-hover:border-accent group-hover:text-accent" : "border-accent bg-accent text-on-accent"}`}>
        <Check size={16} strokeWidth={3} />
      </span>
    </button>
  );
}
