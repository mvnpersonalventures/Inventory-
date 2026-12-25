import Link from "next/link";
import { AreaIcon } from "@/components/areas/icons";
import { pageContext } from "@/lib/page";

export const metadata = { title: "Scan" };

export default async function PickAreaPage() {
  const { db, household } = await pageContext();
  const { data: areas } = await db.from("areas").select("id, name, icon, kind").eq("household_id", household.household_id).order("sort_order");
  return (
    <div className="space-y-4">
      <h1>What are you scanning?</h1>
      <ul className="rows">
        {[...(areas ?? [])].sort((a, b) => Number(b.kind === "storage") - Number(a.kind === "storage")).map((a) => (
          <li key={a.id}>
            <Link href={`/scan/${a.id}`} className="row">
              <AreaIcon name={a.icon} />
              {a.name}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
