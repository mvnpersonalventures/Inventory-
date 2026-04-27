"use client";

type Member = { user_id: string; role: "owner" | "member"; created_at: string };

export function HouseholdMembers({ members }: { members: Member[] }) {
  if (members.length === 0) return <p className="text-sm text-muted">Just you.</p>;
  return (
    <ul className="space-y-1 text-sm">
      {members.map((m) => (
        <li key={m.user_id} className="flex justify-between">
          <span className="font-mono text-xs truncate max-w-[12rem]">{m.user_id.slice(0, 8)}…</span>
          <span className="text-muted">{m.role}</span>
        </li>
      ))}
    </ul>
  );
}
