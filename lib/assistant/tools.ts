import "server-only";

import { z } from "zod";
import type Anthropic from "@anthropic-ai/sdk";
import type { Ctx } from "@/lib/api";
import { addDays, daysBetween } from "@/lib/dates";
import { expectedSpend } from "@/lib/home/forecast";
import { floorName } from "@/lib/home/layout";
import { loadHome, type Home } from "@/lib/home/load";
import { fitTime, sortWork } from "@/lib/home/planner";

/**
 * What the assistant can do. Every read goes through the caller's own database
 * session, so row-level security applies. Nothing here writes: `suggest_actions`
 * hands the user a checklist and their tap saves it. A label or note that tries
 * to instruct the model therefore can't change anything on its own.
 *
 * Results are compact pipe-separated text; it costs about half the tokens of JSON.
 */
export const Suggestions = z.object({
  shopping: z.array(z.object({
    name: z.string().min(1).max(120),
    quantity: z.number().min(0.01).max(999),
    unit: z.string().min(1).max(20),
  })).max(60),
  projects: z.array(z.object({
    title: z.string().min(1).max(120),
    kind: z.enum(["todo", "repair", "remodel"]),
    room: z.string().max(40).nullable().describe("Exact room name from get_home, or null"),
    est_minutes: z.number().int().min(1).max(100_000).nullable(),
    est_cost: z.number().min(0).max(10_000_000).nullable(),
  })).max(20),
});
export type Suggestions = z.infer<typeof Suggestions>;
export type ResolvedSuggestions = {
  shopping: Suggestions["shopping"];
  projects: (Omit<Suggestions["projects"][number], "room"> & { room: string | null; area_id: string | null })[];
};

const inputs = {
  get_home: z.object({}),
  search_inventory: z.object({
    query: z.string().max(80).nullable().describe("Words to match in name or brand. Null lists everything."),
    room: z.string().max(40).nullable().describe("Limit to one room or storage unit. Null searches the whole house."),
  }),
  get_work: z.object({
    minutes_available: z.number().int().min(5).max(5000).nullable()
      .describe("Free time in minutes. When set, also returns the most urgent set that fits."),
  }),
  suggest_actions: Suggestions,
};
type ToolName = keyof typeof inputs;

const descriptions: Record<ToolName, string> = {
  get_home:
    "The house itself: rooms with sizes, and every appliance and system with age, condition, chance of failing in the next 12 months, likely replacement window and cost. Also the household's own notes, such as where shutoffs are and who to call. Call this for questions about budget, renovation, replacement, failure, emergencies or where something is in the house.",
  search_inventory:
    "What is in stock (food, supplies, tools) with quantities, expiry dates and location, plus what is already on the shopping list. Call this before saying what the user has or needs to buy.",
  get_work:
    "Maintenance that is due, open to-dos, repairs, remodel projects and ideas, each with time and cost estimates. Call this for questions about what to work on or what is due.",
  suggest_actions:
    "Show the user a checklist of shopping items and projects they can add with one tap. Use it whenever your answer includes things to buy or jobs to do. It saves nothing by itself. Pass an empty array for a list you don't need.",
};

export const TOOLS: Anthropic.Tool[] = (Object.keys(inputs) as ToolName[]).map((name) => ({
  name,
  description: descriptions[name],
  // Stream long suggestion lists as they are written; inputs are validated in run().
  eager_input_streaming: true,
  input_schema: z.toJSONSchema(inputs[name]) as Anthropic.Tool.InputSchema,
}));

export const STATUS: Record<ToolName, string> = {
  get_home: "Looking over your house",
  search_inventory: "Checking what you have",
  get_work: "Checking what's due",
  suggest_actions: "Putting together a list",
};

const MAX_ROWS = 400;
/** Free text can't break the row format or pose as another row. */
const cell = (v: string | number | null | undefined) => (v === null || v === undefined || v === "" ? "-" : String(v).replace(/[|\r\n]+/g, " "));
const row = (...v: (string | number | null | undefined)[]) => v.map(cell).join("|");
const money = (v: number | null) => (v === null ? null : `$${Math.round(v)}`);

export function describeHome(home: Home, today: string, spec: { year_built: number | null; square_feet: number | null }): string {
  const top = Math.max(0, ...home.areas.map((a) => a.floor ?? 0));
  const name = new Map(home.areas.map((a) => [a.id, a.name]));
  const attic = home.areas.some((a) => a.floor === top && a.name === "Attic");
  const assets = [...home.assets].sort((a, b) => (b.forecast?.risk12m ?? -1) - (a.forecast?.risk12m ?? -1));
  return [
    `Built ${spec.year_built ?? "unknown"}, ${spec.square_feet ?? "unknown"} sq ft.`,
    "ROOMS name|floor|size ft (~ is an estimate from photos)|inside|flooring|photos",
    ...home.areas.map((a) => row(a.name, a.floor === null ? null : floorName(a.floor, top, attic), a.w ? `${a.size_estimated ? "~" : ""}${a.w}x${a.d}` : null, name.get(a.parent_id ?? ""), a.floor_material, home.photos.filter((p) => p.area_id === a.id).length || null)),
    "APPLIANCES name|kind|room|age yr|condition|12-month failure chance|likely replacement (middle half of cases)|replacement cost|warranty until|notes",
    ...assets.map((a) => row(
      [a.name, a.brand, a.model].filter(Boolean).join(" "), a.kind, a.place, a.forecast?.ageYears.toFixed(1), a.condition,
      a.forecast ? `${Math.round(a.forecast.risk12m * 100)}%` : "unknown, no install date",
      a.forecast ? `${a.forecast.earliest.slice(0, 7)} to ${a.forecast.latest.slice(0, 7)}` : null,
      money(a.forecast?.cost ?? a.replacement_cost), a.warranty_until, a.notes?.slice(0, 200))),
    ...(assets.length ? [`Expected replacement spend over 5 years: ${money(expectedSpend(home.assets, today, 5))}`] : ["None recorded yet."]),
  ].join("\n");
}

export function describeWork(home: Home, today: string, minutes: number | null): string {
  const fmt = (w: Home["work"][number]) =>
    row(w.title, w.source, w.place, w.due ? `${w.due}${w.due < today ? ` (${daysBetween(w.due, today)}d overdue)` : ""}` : null, w.minutes, money(w.cost), w.priority, w.part === "have" ? "in stock" : w.part === "listed" ? "on shopping list" : null);
  const soon = home.work.filter((w) => w.source === "project" || !w.due || w.due <= addDays(today, 90));
  const ideas = home.projects.filter((p) => p.status === "idea");
  const fits = minutes ? fitTime(home.work, minutes, today) : [];
  return [
    "WORK title|type|room|due|minutes|cost|priority (1 is highest)|spare part, most urgent first",
    ...(soon.length ? sortWork(soon, today).slice(0, MAX_ROWS).map(fmt) : ["Nothing in the next 90 days."]),
    ...(ideas.length ? ["IDEAS title|kind|minutes|cost|notes", ...ideas.map((p) => row(p.title, p.kind, p.est_minutes, money(p.est_cost), p.notes?.slice(0, 200)))] : []),
    ...(minutes ? [`FITS IN ${minutes} MIN: ${fits.length ? fits.map((w) => `${cell(w.title)} (${w.minutes} min)`).join("; ") : "nothing with a time estimate"}`] : []),
  ].join("\n");
}

export function createToolRunner({ db, household }: Ctx, today: string, onSuggest: (s: ResolvedSuggestions) => void) {
  let cached: Promise<Home> | null = null;
  const home = () => (cached ??= loadHome(db, household.household_id, today));

  async function searchInventory(query: string | null, room: string | null): Promise<string> {
    const { areas } = await home();
    const names = new Map(areas.map((a) => [a.id, a.name]));
    let q = db.from("items").select("name, brand, quantity, unit, expiration_date, area_id", { count: "exact" })
      .eq("household_id", household.household_id).is("deleted_at", null);
    if (room) {
      const area = areas.find((a) => a.name.toLowerCase() === room.toLowerCase());
      if (!area) return `No room called ${cell(room)}. Rooms: ${areas.map((a) => cell(a.name)).join(", ")}`;
      // A kitchen search should include the fridge standing in it.
      q = q.in("area_id", [area.id, ...areas.filter((a) => a.parent_id === area.id).map((a) => a.id)]);
    }
    // Only letters and digits reach the filter string, so it can't be extended.
    const words = (query ?? "").split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 6);
    if (words.length) q = q.or(words.flatMap((w) => [`name.ilike.%${w}%`, `brand.ilike.%${w}%`]).join(","));
    const [items, list] = await Promise.all([
      q.order("name").limit(MAX_ROWS),
      db.from("shopping_list_items").select("name, quantity, unit").eq("household_id", household.household_id).is("completed_at", null).limit(100),
    ]);
    if (items.error ?? list.error) throw new Error("inventory lookup failed");
    const rows = items.data!;
    return [
      "IN STOCK name|brand|quantity|unit|expires|where",
      ...(rows.length ? rows.map((i) => row(i.name, i.brand, i.quantity, i.unit, i.expiration_date && i.expiration_date < today ? `${i.expiration_date} EXPIRED` : i.expiration_date, names.get(i.area_id))) : ["No matches."]),
      ...((items.count ?? 0) > rows.length ? [`Showing ${rows.length} of ${items.count}. Search for specific words to see the rest.`] : []),
      `ALREADY ON SHOPPING LIST: ${list.data!.map((i) => `${cell(i.name)} (${i.quantity} ${cell(i.unit)})`).join(", ") || "empty"}`,
    ].join("\n");
  }

  return async function run(name: string, raw: unknown): Promise<{ content: string; is_error?: boolean }> {
    if (!(name in inputs)) return { content: `Unknown tool ${name}`, is_error: true };
    const parsed = inputs[name as ToolName].safeParse(raw);
    if (!parsed.success) return { content: `Invalid input: ${z.prettifyError(parsed.error)}`, is_error: true };
    try {
      switch (name as ToolName) {
        case "get_home": {
          const [{ data }, notes] = await Promise.all([
            db.from("households").select("year_built, square_feet").eq("id", household.household_id).maybeSingle(),
            db.from("home_notes").select("title, body, phone").eq("household_id", household.household_id).limit(100),
          ]);
          const info = (notes.data ?? []).map((n) => row(n.title, n.body, n.phone));
          return { content: [describeHome(await home(), today, data ?? { year_built: null, square_feet: null }), "HOUSE INFO title|details|phone", ...(info.length ? info : ["None written down yet."])].join("\n") };
        }
        case "search_inventory": {
          const i = parsed.data as z.infer<typeof inputs.search_inventory>;
          return { content: await searchInventory(i.query, i.room) };
        }
        case "get_work":
          return { content: describeWork(await home(), today, (parsed.data as z.infer<typeof inputs.get_work>).minutes_available) };
        case "suggest_actions": {
          const s = parsed.data as Suggestions;
          const { areas } = await home();
          onSuggest({
            shopping: s.shopping,
            projects: s.projects.map((p) => {
              const area = areas.find((a) => a.name.toLowerCase() === p.room?.toLowerCase());
              return { ...p, room: area?.name ?? null, area_id: area?.id ?? null };
            }),
          });
          return { content: "Shown to the user as a checklist below your answer. Nothing is saved until they tap Add. Don't repeat the list in text." };
        }
      }
    } catch (e) {
      console.error("assistant tool failed", name, e);
      return { content: "That lookup failed. Tell the user you couldn't check this.", is_error: true };
    }
  };
}
