import Link from "next/link";
import { ChevronRight, Download, LayoutGrid, LifeBuoy, Mail, Users, Wrench } from "lucide-react";
import { HomeSwitcher } from "@/components/homes/HomeSwitcher";
import { Reminders } from "@/components/settings/Reminders";
import { SignOut } from "@/components/settings/SignOut";
import { serverEnv } from "@/lib/env.server";
import { listHomes } from "@/lib/household";
import { pageContext } from "@/lib/page";

export const metadata = { title: "Settings" };

const links = [
  { href: "/house", label: "Floor plan and rooms", icon: LayoutGrid },
  { href: "/assets", label: "Appliances and systems", icon: Wrench },
  { href: "/info", label: "House info: shutoffs, who to call", icon: LifeBuoy },
  { href: "/settings/household", label: "Home and family", icon: Users },
];
const support = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;

export default async function SettingsPage() {
  const { household } = await pageContext();
  const homes = await listHomes();
  return (
    <div className="space-y-6">
      {homes.length > 1 ? <HomeSwitcher homes={homes} current={household} /> : <h1>Settings</h1>}
      <ul className="rows">
        {links.map(({ href, label, icon: Icon }) => (
          <li key={href}><Link href={href} className="row"><Icon size={20} aria-hidden /><span className="flex-1">{label}</span><ChevronRight size={18} className="text-muted" aria-hidden /></Link></li>
        ))}
        {homes.length === 1 && <li><Link href="/onboarding" className="row"><span className="flex-1 pl-8">Add another home</span><ChevronRight size={18} className="text-muted" aria-hidden /></Link></li>}
      </ul>
      <Reminders />
      <section className="space-y-2">
        <h2>Your data</h2>
        <ul className="rows">
          {[["inventory", "Inventory"], ["appliances", "Appliances"], ["upkeep", "Upkeep history"]].map(([what, label]) => (
            <li key={what}><a href={`/api/export?what=${what}`} download className="row"><Download size={20} aria-hidden /><span className="flex-1">{label}</span><span className="text-sm text-muted">Spreadsheet</span></a></li>
          ))}
        </ul>
        <p className="text-sm text-muted">Handy for an insurance claim, or for the next owner.</p>
      </section>
      {support && <a href={`mailto:${support}`} className="btn-secondary w-full"><Mail size={18} aria-hidden /> Get help or send feedback</a>}
      {serverEnv().SHOW_SETUP_CHECK && <Link href="/settings/check" className="btn-secondary w-full">Setup check</Link>}
      <SignOut />
      <Link href="/settings/account" className="block py-2 text-center text-sm text-muted underline">Delete account</Link>
    </div>
  );
}
