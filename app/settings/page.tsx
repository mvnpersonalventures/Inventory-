import Link from "next/link";
import { ChevronRight, Users, Box, LogOut } from "lucide-react";

const sections = [
  { href: "/settings/household", label: "Household & members", icon: Users },
  { href: "/settings/areas", label: "Areas", icon: Box },
];

export default function SettingsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Settings</h1>
      <ul className="space-y-2">
        {sections.map((s) => {
          const Icon = s.icon;
          return (
            <li key={s.href}>
              <Link href={s.href} className="card flex items-center justify-between hover:border-accent/40">
                <span className="flex items-center gap-3">
                  <Icon size={20} aria-hidden />
                  {s.label}
                </span>
                <ChevronRight size={18} className="text-muted" />
              </Link>
            </li>
          );
        })}
        <li>
          <form action="/api/auth/sign-out" method="post">
            <button className="card w-full flex items-center gap-3 text-danger" type="submit">
              <LogOut size={20} aria-hidden /> Sign out
            </button>
          </form>
        </li>
      </ul>
    </div>
  );
}
