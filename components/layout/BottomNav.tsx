"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ShoppingBag, Settings, Camera } from "lucide-react";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/", label: "Home", icon: Home },
  { href: "/scan", label: "Scan", icon: Camera },
  { href: "/shopping-list", label: "List", icon: ShoppingBag },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function BottomNav() {
  const pathname = usePathname();
  if (pathname.startsWith("/sign-in") || pathname.startsWith("/onboarding") || pathname === "/auth/callback") {
    return null;
  }
  return (
    <nav className="fixed bottom-0 inset-x-0 border-t border-border bg-card/90 backdrop-blur supports-[backdrop-filter]:bg-card/70">
      <ul className="mx-auto flex max-w-2xl items-stretch justify-around"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        {tabs.map((t) => {
          const active = pathname === t.href || pathname.startsWith(t.href + "/");
          const Icon = t.icon;
          return (
            <li key={t.href} className="flex-1">
              <Link
                href={t.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 py-3 text-xs",
                  active ? "text-accent" : "text-muted",
                )}
              >
                <Icon size={22} aria-hidden />
                <span>{t.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
