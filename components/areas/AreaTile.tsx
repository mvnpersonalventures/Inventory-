import Link from "next/link";
import { iconFor } from "@/components/areas/icons";

type Area = { id: string; name: string; icon: string; color: string };

export function AreaTile({ area, itemCount }: { area: Area; itemCount: number }) {
  const Icon = iconFor(area.icon);
  return (
    <Link
      href={`/areas/${area.id}`}
      className="card hover:border-accent/40 transition flex flex-col gap-3"
    >
      <div className="flex items-center justify-between">
        <Icon size={28} aria-hidden />
        <span className="text-xs text-muted">{itemCount} items</span>
      </div>
      <span className="font-medium">{area.name}</span>
    </Link>
  );
}
