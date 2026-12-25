"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ListChecks, MessageCircle, Package, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/", label: "Home", icon: Home, also: ["/house", "/assets", "/info"] },
  { href: "/plan", label: "To-do", icon: ListChecks, also: [] },
  { href: "/ask", label: "Ask", icon: MessageCircle, also: [] },
  { href: "/inventory", label: "Inventory", icon: Package, also: ["/areas", "/items", "/scan", "/shopping-list"] },
  { href: "/settings", label: "Settings", icon: Settings, also: [] },
];
const HIDDEN = ["/sign-in", "/onboarding", "/auth", "/join"];

export function BottomNav() {
  const pathname = usePathname();
  if (HIDDEN.some((p) => pathname.startsWith(p))) return null;
  return (
    <nav aria-label="Main" className="fixed bottom-0 inset-x-0 z-10 border-t border-border bg-card" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <ul className="mx-auto flex max-w-2xl">
        {tabs.map(({ href, label, icon: Icon, also }) => {
          const active = pathname === href || [...(href === "/" ? [] : [href]), ...also].some((p) => pathname.startsWith(p));
          return (
            <li key={href} className="flex-1">
              <Link href={href} aria-current={active ? "page" : undefined} className={cn("flex h-16 flex-col items-center justify-center gap-1 text-xs", active ? "text-accent font-semibold" : "text-muted")}>
                <Icon size={22} aria-hidden strokeWidth={active ? 2.4 : 2} />{label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
