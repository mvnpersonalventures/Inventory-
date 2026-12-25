import { CompleteButton } from "@/components/plan/CompleteButton";
import { dueLabel } from "@/lib/dates";
import type { WorkItem } from "@/lib/home/planner";
import { minutesLabel, moneyLabel } from "@/lib/utils";

export function WorkRow({ work, today, onOpen }: { work: WorkItem; today: string; onOpen?: () => void }) {
  const late = work.due !== null && work.due < today;
  const body = (
    <>
      <span className="block font-medium">{work.title}</span>
      <span className="block text-sm text-muted">
        {work.due && <span className={late ? "text-danger font-medium" : undefined}>{dueLabel(work.due, today)}</span>}
        {[work.due ? "" : null, work.place, minutesLabel(work.minutes), work.cost ? moneyLabel(work.cost) : null, work.part === "have" ? "part in stock" : work.part === "listed" ? "part on your list" : null].filter((x) => x !== null).join(" · ")}
      </span>
    </>
  );
  return (
    <li className="row">
      <CompleteButton work={work} today={today} />
      {onOpen ? <button type="button" className="min-w-0 flex-1 text-left" onClick={onOpen}>{body}</button> : <div className="min-w-0 flex-1">{body}</div>}
    </li>
  );
}
