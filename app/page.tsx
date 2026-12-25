import Link from "next/link";
import { Camera, ChevronRight, Pencil } from "lucide-react";
import { AskBox } from "@/components/ask/AskBox";
import { HomeSwitcher } from "@/components/homes/HomeSwitcher";
import { HouseView } from "@/components/house/HouseView";
import { WorkRow } from "@/components/plan/WorkRow";
import { windowText } from "@/components/assets/ForecastText";
import { addDays, dueLabel } from "@/lib/dates";
import { loadHome } from "@/lib/home/load";
import { sortWork } from "@/lib/home/planner";
import { toView } from "@/lib/home/view";
import { listHomes } from "@/lib/household";
import { pageContext } from "@/lib/page";

export default async function HomePage() {
  const { db, household, today } = await pageContext();
  const [home, food, low] = await Promise.all([
    loadHome(db, household.household_id, today),
    db.from("items").select("id, name, expiration_date").eq("household_id", household.household_id).is("deleted_at", null).gt("quantity", 0)
      .lte("expiration_date", addDays(today, 5)).order("expiration_date").limit(5),
    db.from("items").select("id", { count: "exact", head: true }).eq("household_id", household.household_id).is("deleted_at", null).eq("is_low", true),
  ]);
  const homes = await listHomes();
  const { rooms, hasAttic } = toView(home, today);
  const next = sortWork(home.work.filter((w) => !w.due || w.due <= addDays(today, 14)), today).slice(0, 4);
  const risky = home.assets.filter((a) => a.forecast?.level === "high").sort((a, b) => b.forecast!.risk12m - a.forecast!.risk12m).slice(0, 3);
  const ageless = home.assets.filter((a) => !a.forecast);

  return (
    <div className="space-y-7">
      <header className="flex items-center justify-between gap-3">
        <HomeSwitcher homes={homes} current={household} />
        {rooms.length > 0 && (
          <span className="flex shrink-0 gap-2">
            <Link href="/house/photos" className="chip"><Camera size={15} aria-hidden /> Add photos</Link>
            <Link href="/house" className="chip" aria-label="Edit plan"><Pencil size={15} aria-hidden /></Link>
          </span>
        )}
      </header>

      {rooms.length > 0 ? (
        <section aria-label="House model">
          <HouseView rooms={rooms} hasAttic={hasAttic} legend />
        </section>
      ) : (
        <section className="card space-y-3">
          <h2 className="text-lg">Start with your house</h2>
          <p className="text-muted">Take photos of your rooms, add a floor plan, or both. The app builds a 3D model that looks like your home and finds the appliances in it.</p>
          <Link href="/house" className="btn-primary w-full">Build my house</Link>
        </section>
      )}

      <AskBox />

      <section className="space-y-2">
        <div className="flex items-center justify-between"><h2>Up next</h2><Link href="/plan" className="text-accent font-medium py-1">All to-dos</Link></div>
        {next.length ? <ul className="rows">{next.map((w) => <WorkRow key={w.id} work={w} today={today} />)}</ul>
          : <p className="card text-muted">{home.assets.length ? "Nothing due in the next two weeks." : <>Add an appliance and its upkeep schedule appears here. <Link className="text-accent font-medium" href="/assets/new">Add one</Link></>}</p>}
      </section>

      {(risky.length > 0 || ageless.length > 0 || Boolean(food.data?.length) || Boolean(low.count)) && (
        <section className="space-y-2">
          <h2>Heads up</h2>
          <ul className="rows">
            {risky.map((a) => <Notice key={a.id} href={`/assets/${a.id}`} title={`${a.name} is near the end of its life`} detail={`Replacement ${windowText(a.forecast!)}`} />)}
            {ageless.length > 0 && <Notice href={ageless.length === 1 ? `/assets/${ageless[0]!.id}` : "/assets"} title={ageless.length === 1 ? `${ageless[0]!.name} has no age yet` : `${ageless.length} appliances have no age yet`} detail="Photograph the label to see when it may need replacing" />}
            {food.data?.map((i) => <Notice key={i.id} href={`/items/${i.id}`} title={`Use up: ${i.name}`} detail={i.expiration_date! < today ? "Past its date" : dueLabel(i.expiration_date!, today).replace("Due", "Expires")} />)}
            {Boolean(low.count) && <Notice href="/shopping-list" title={`${low.count} ${low.count === 1 ? "item is" : "items are"} running low`} detail="See shopping list" />}
          </ul>
        </section>
      )}

      <ul className="rows font-medium">
        <li><Link href="/assets" className="row justify-between">Appliances and replacement forecast <ChevronRight size={18} className="text-muted" aria-hidden /></Link></li>
        <li><Link href="/info" className="row justify-between">Shutoffs, breakers and who to call <ChevronRight size={18} className="text-muted" aria-hidden /></Link></li>
      </ul>
    </div>
  );
}

function Notice({ href, title, detail }: { href: string; title: string; detail: string }) {
  return (
    <li><Link href={href} className="row">
      <span className="flex-1 min-w-0"><span className="block font-medium">{title}</span><span className="block text-sm text-muted">{detail}</span></span>
      <ChevronRight size={18} className="text-muted shrink-0" aria-hidden />
    </Link></li>
  );
}
