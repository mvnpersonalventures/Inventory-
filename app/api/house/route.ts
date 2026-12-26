import { withBody, withHousehold, dbFail, fail } from "@/lib/api";
import { generateHouse } from "@/lib/home/layout";
import { HouseSpec } from "@/lib/schemas/home";

/** Builds the starting house model. Rooms that already exist keep their contents. */
export async function POST(req: Request) {
  return withBody(req, HouseSpec, async ({ year_built, ...spec }, { db, household }) => {
    const { data: areas, error } = await db.from("areas")
      .select("id, name, icon, color, kind, parent_id, sort_order, is_default, floor")
      .eq("household_id", household.household_id);
    if (error) return dbFail(error);
    if (areas.some((a) => a.floor !== null)) return fail("Your house model already exists. Edit it instead.", 409);

    const existing = new Map(areas.map((a) => [a.name.toLowerCase(), a]));
    const rooms = generateHouse(spec).map((r, i) => {
      const old = existing.get(r.name.toLowerCase());
      return {
        id: old?.id ?? crypto.randomUUID(),
        household_id: household.household_id,
        name: old?.name ?? r.name, icon: old?.icon ?? r.icon, color: old?.color ?? "slate",
        kind: "room" as const, is_default: old?.is_default ?? false,
        parent_id: null as string | null, sort_order: old?.sort_order ?? 100 + i,
        floor: r.floor as number | null, x: r.x as number | null, y: r.y as number | null, w: r.w as number | null, d: r.d as number | null,
      };
    });
    const idOf = (name: string) => rooms.find((r) => r.name.toLowerCase() === name)?.id ?? null;
    // Put the two default fridges somewhere sensible until the user moves them.
    const fridges = areas.filter((a) => a.kind === "storage" && a.is_default).map((a) => ({
      id: a.id, household_id: household.household_id, name: a.name, icon: a.icon, color: a.color,
      kind: "storage" as const, is_default: true, sort_order: a.sort_order,
      parent_id: /downstairs/i.test(a.name) ? idOf("basement") ?? idOf("garage") ?? idOf("kitchen") : idOf("kitchen"),
      floor: null, x: null, y: null, w: null, d: null,
    }));
    // One statement, so a failure can't leave half a house. Rooms go first:
    // fridges reference them.
    const saved = await db.from("areas").upsert([...rooms, ...fridges]);
    if (saved.error) return dbFail(saved.error);
    // Owners only (RLS); a member can still build the model.
    await db.from("households").update({ year_built, square_feet: spec.square_feet }).eq("id", household.household_id);
    return Response.json({ rooms: rooms.length }, { status: 201 });
  });
}

/** Clears the floor plan so it can be rebuilt. Rooms and their contents stay. */
export async function DELETE() {
  return withHousehold(async ({ db, household }) => {
    const { error } = await db.from("areas").update({ floor: null, x: null, y: null, w: null, d: null, layout: null })
      .eq("household_id", household.household_id);
    return error ? dbFail(error) : Response.json({ ok: true });
  });
}
