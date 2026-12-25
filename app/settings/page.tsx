import Link from "next/link";
import { ChevronRight, LayoutGrid, Users, Wrench } from "lucide-react";
import { Reminders } from "@/components/settings/Reminders";
import { SignOut } from "@/components/settings/SignOut";
import { pageContext } from "@/lib/page";

export const metadata = { title: "Settings" };

const links = [
  { href: "/house", label: "Floor plan and rooms", icon: LayoutGrid },
  { href: "/assets", label: "Appliances and systems", icon: Wrench },
  { href: "/settings/household", label: "Family", icon: Users },
];

export default async function SettingsPage() {
  await pageContext();
  return (
    <div className="space-y-5">
      <h1>Settings</h1>
      <ul className="rows">
        {links.map(({ href, label, icon: Icon }) => (
          <li key={href}><Link href={href} className="row"><Icon size={20} aria-hidden /><span className="flex-1">{label}</span><ChevronRight size={18} className="text-muted" aria-hidden /></Link></li>
        ))}
      </ul>
      <Reminders />
      <SignOut />
      <Link href="/settings/account" className="block py-2 text-center text-sm text-muted underline">Delete account</Link>
    </div>
  );
}
