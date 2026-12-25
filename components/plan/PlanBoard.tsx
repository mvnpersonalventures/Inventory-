"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { WorkRow } from "@/components/plan/WorkRow";
import { Sheet } from "@/components/ui/Sheet";
import { api, messageOf } from "@/lib/client";
import { addDays } from "@/lib/dates";
import type { Asset, Home, Project, Task } from "@/lib/home/load";
import { fitTime, sortWork, type WorkItem } from "@/lib/home/planner";
import { supplyName } from "@/lib/home/supplies";
import { cn, minutesLabel, moneyLabel } from "@/lib/utils";

type Option = { id: string; name: string };
type Editing = { type: "project"; value: Partial<Project> } | { type: "task"; value: Partial<Task> };
const TIMES = [[30, "30 min"], [60, "1 hr"], [120, "2 hrs"], [240, "Half a day"], [480, "A full day"]] as const;

export function PlanBoard({ work, tasks, projects, rooms, assets, parts, today }: {
  work: WorkItem[]; tasks: Task[]; projects: Project[]; rooms: Option[]; assets: Asset[]; parts: Home["parts"]; today: string;
}) {
  const [time, setTime] = useState<number | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const soon = addDays(today, 30);
  const sorted = sortWork(work, today);
  const upkeep = sorted.filter((w) => w.source === "maintenance");
  const groups = [
    { title: "Overdue", list: upkeep.filter((w) => w.due! < today) },
    { title: "Next 30 days", list: upkeep.filter((w) => w.due! >= today && w.due! <= soon) },
    { title: "Projects", list: sorted.filter((w) => w.source === "project") },
  ];
  const later = upkeep.filter((w) => w.due! > soon).sort((a, b) => a.due!.localeCompare(b.due!));
  const ideas = projects.filter((p) => p.status === "idea");
  const picks = time ? fitTime(work, time, today) : [];

  function open(w: WorkItem) {
    if (w.source === "project") setEditing({ type: "project", value: projects.find((p) => p.id === w.id)! });
    else setEditing({ type: "task", value: tasks.find((t) => t.id === w.id)! });
  }
  const row = (w: WorkItem) => <WorkRow key={w.id} work={w} today={today} onOpen={() => open(w)} />;

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <h1>To-do</h1>
        <button type="button" className="btn-primary" onClick={() => setEditing({ type: "project", value: {} })}><Plus size={18} /> Add</button>
      </header>

      <section className="space-y-3">
        <h2>Got some time?</h2>
        <div className="flex gap-2 overflow-x-auto -mx-4 px-4 [scrollbar-width:none]">
          {TIMES.map(([m, label]) => (
            <button key={m} type="button" aria-pressed={time === m} className={cn("chip", time === m && "chip-on")} onClick={() => setTime(time === m ? null : m)}>{label}</button>
          ))}
        </div>
        {time && (picks.length ? (
          <>
            <ul className="rows border-accent">{picks.map(row)}</ul>
            <p className="text-sm text-muted">About {minutesLabel(picks.reduce((s, p) => s + (p.minutes ?? 0), 0))} in total, most urgent first.</p>
          </>
        ) : <p className="text-sm text-muted">Nothing due fits that time. Add time estimates to your projects so they can show up here.</p>)}
      </section>

      {!picks.length && groups.map((g) => g.list.length > 0 && (
        <section key={g.title} className="space-y-2">
          <h2>{g.title} <span className="text-muted font-normal">{g.list.length}</span></h2>
          <ul className="rows">{g.list.map(row)}</ul>
        </section>
      ))}
      {work.length + ideas.length === 0 && (
        <p className="card text-muted">Nothing here yet. Add your appliances and their upkeep shows up on its own, or add a project.</p>
      )}

      {ideas.length > 0 && (
        <section className="space-y-2">
          <h2>Ideas</h2>
          <ul className="rows">
            {ideas.map((p) => (
              <li key={p.id}><button type="button" className="row w-full text-left" onClick={() => setEditing({ type: "project", value: p })}>
                <span className="flex-1">{p.title}</span><span className="text-sm text-muted">{moneyLabel(p.est_cost)}</span>
              </button></li>
            ))}
          </ul>
        </section>
      )}
      {later.length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold py-2">Later <span className="text-muted font-normal">{later.length}</span></summary>
          <ul className="rows mt-2">{later.map(row)}</ul>
        </details>
      )}

      {editing && <Editor editing={editing} rooms={rooms} assets={assets} parts={parts} today={today} onType={(type) => setEditing({ type, value: {} } as Editing)} onClose={() => setEditing(null)} />}
    </div>
  );
}

const PRIORITIES = [[1, "High"], [2, "Normal"], [3, "Low"]] as const;

function Editor({ editing, rooms, assets, parts, today, onType, onClose }: { editing: Editing; rooms: Option[]; assets: Asset[]; parts: Home["parts"]; today: string; onType: (t: Editing["type"]) => void; onClose: () => void }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { type, value } = editing;
  const id = value.id;
  const base = type === "project" ? "/api/projects" : "/api/maintenance";

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try { await action(); router.refresh(); onClose(); } catch (e) { setError(messageOf(e)); setBusy(false); }
  }
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => (f.get(k) as string)?.trim() || null;
    const num = (k: string) => (text(k) === null ? null : Number(text(k)));
    const hours = num("hours");
    const shared = { title: text("title"), area_id: text("area_id"), asset_id: text("asset_id"), est_minutes: hours ? Math.max(1, Math.round(hours * 60)) : null, est_cost: num("est_cost") };
    const body = type === "project"
      ? { ...shared, kind: text("kind"), status: text("status"), priority: num("priority"), due_on: text("due_on"), notes: text("notes") }
      : { ...shared, interval_days: num("interval_days"), next_due_on: text("next_due_on"), supplies: text("supplies") };
    void run(() => (id ? api(`${base}/${id}`, "PATCH", body) : api(base, "POST", body)));
  }
  const p = value as Partial<Project>;
  const t = value as Partial<Task>;
  const part = id ? parts[id] : undefined;

  return (
    <Sheet title={id ? value.title! : "Add to your list"} onClose={onClose}>
      {type === "task" && id && (
        <section className="card space-y-3">
          <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void run(() => api(`${base}/${id}/complete`, "POST", { done_on: f.get("done_on"), cost: f.get("cost") ? Number(f.get("cost")) : null })); }}>
            <div className="flex-1"><label className="label" htmlFor="d-on">Done on</label><input id="d-on" name="done_on" type="date" className="input" required max={today} defaultValue={today} /></div>
            <div className="w-24"><label className="label" htmlFor="d-cost">Paid ($)</label><input id="d-cost" name="cost" type="number" inputMode="decimal" min={0} step="any" className="input" /></div>
            <button className="btn-primary" disabled={busy}>Done</button>
          </form>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Not now"><span className="w-full text-sm text-muted">Not now? Remind me</span>
            {([[7, "in a week"], [30, "in a month"], [t.interval_days!, "next time it's due"]] as const).map(([days, label]) => <button key={label} type="button" className="chip" disabled={busy} onClick={() => run(() => api(`${base}/${id}`, "PATCH", { next_due_on: addDays(today, days) }))}>{label}</button>)}
          </div>
        </section>
      )}
      <form onSubmit={submit} className="space-y-4" key={type}>
        {!id && (
          <div className="flex gap-2" role="group" aria-label="Kind of job">
            <button type="button" aria-pressed={type === "project"} className={cn("chip", type === "project" && "chip-on")} onClick={() => onType("project")}>One-time project</button>
            <button type="button" aria-pressed={type === "task"} className={cn("chip", type === "task" && "chip-on")} onClick={() => onType("task")}>Repeating upkeep</button>
          </div>
        )}
        <Field label="What needs doing?" name="title"><input id="f-title" name="title" className="input" required maxLength={120} defaultValue={value.title} placeholder={type === "project" ? "Repaint the guest room" : "Replace HVAC filter"} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Room" name="area_id"><Select name="area_id" value={value.area_id} options={rooms} /></Field>
          <Field label="Appliance" name="asset_id"><Select name="asset_id" value={value.asset_id} options={assets} /></Field>
          <Field label="Hours" name="hours"><input id="f-hours" name="hours" className="input" type="number" inputMode="decimal" min={0} max={1600} step="any" defaultValue={value.est_minutes ? Math.round(value.est_minutes / 6) / 10 : ""} /></Field>
          <Field label="Cost ($)" name="est_cost"><input id="f-est_cost" name="est_cost" className="input" type="number" inputMode="decimal" min={0} step="any" defaultValue={value.est_cost ?? ""} /></Field>
          {type === "project" ? (
            <>
              <Field label="Type" name="kind"><select id="f-kind" name="kind" className="input" defaultValue={p.kind ?? "todo"}><option value="todo">To-do</option><option value="repair">Repair</option><option value="remodel">Remodel</option></select></Field>
              <Field label="Status" name="status"><select id="f-status" name="status" className="input" defaultValue={p.status ?? "planned"}><option value="idea">Idea</option><option value="planned">Planned</option><option value="in_progress">In progress</option></select></Field>
              <Field label="Priority" name="priority"><select id="f-priority" name="priority" className="input" defaultValue={p.priority ?? 2}>{PRIORITIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
              <Field label="Due" name="due_on"><input id="f-due_on" name="due_on" className="input" type="date" defaultValue={p.due_on ?? ""} /></Field>
            </>
          ) : (
            <>
              <Field label="Repeat every (days)" name="interval_days"><input id="f-interval_days" name="interval_days" className="input" type="number" inputMode="numeric" min={1} max={7300} required defaultValue={t.interval_days ?? 90} /></Field>
              <Field label="Next due" name="next_due_on"><input id="f-next_due_on" name="next_due_on" className="input" type="date" required defaultValue={t.next_due_on ?? today} /></Field>
            </>
          )}
        </div>
        {type === "project"
          ? <Field label="Notes" name="notes"><textarea id="f-notes" name="notes" className="input" rows={3} maxLength={2000} defaultValue={p.notes ?? ""} /></Field>
          : <Field label="Supplies" name="supplies"><input id="f-supplies" name="supplies" className="input" maxLength={200} defaultValue={t.supplies ?? ""} placeholder="16x25x1 filter" /></Field>}
        {type === "task" && id && t.supplies && (part
          ? <p className="text-sm text-muted">{part === "have" ? "You have this in stock." : "This is on your shopping list."}</p>
          : <button type="button" className="btn-secondary w-full" disabled={busy} onClick={() => run(() => api("/api/shopping-list", "POST", { name: supplyName({ supplies: t.supplies! }, assets.find((a) => a.id === t.asset_id)), task_id: id }))}>Add supplies to shopping list</button>)}
        {error && <p role="alert" className="text-danger text-sm">{error}</p>}
        <div className="flex gap-2">
          <button className={cn(type === "task" && id ? "btn-secondary" : "btn-primary", "flex-1")} disabled={busy}>{id ? "Save changes" : "Save"}</button>
          {id && <button type="button" className="btn-danger" disabled={busy} onClick={() => confirm("Delete this?") && run(() => api(`${base}/${id}`, "DELETE"))}>Delete</button>}
        </div>
      </form>
    </Sheet>
  );
}

function Field({ label, name, children }: { label: string; name: string; children: React.ReactNode }) {
  return <div><label className="label" htmlFor={`f-${name}`}>{label}</label>{children}</div>;
}
function Select({ name, value, options }: { name: string; value?: string | null; options: Option[] }) {
  return <select id={`f-${name}`} name={name} className="input" defaultValue={value ?? ""}><option value="">None</option>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>;
}
