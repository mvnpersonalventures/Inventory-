/**
 * What the app knows about each kind of appliance or system before the user
 * tells it anything. Lifespans and costs are ballpark US defaults: every one can
 * be overridden per asset (life_years, replacement_cost).
 */
export type MaintenanceTemplate = {
  title: string;
  days: number;
  minutes: number;
  cost: number;
  supplies?: string;
};

export type AssetKind = {
  label: string;
  /** Typical service life in years. */
  life: number;
  cost: number;
  /** What failure does to the rest of the house. Weighs replacement order. */
  impact: "low" | "medium" | "high";
  maintenance: MaintenanceTemplate[];
};

const kinds = {
  refrigerator: {
    label: "Refrigerator", life: 13, cost: 1800, impact: "medium",
    maintenance: [
      { title: "Replace water filter", days: 182, minutes: 10, cost: 50, supplies: "Water filter for this model" },
      { title: "Vacuum condenser coils", days: 365, minutes: 30, cost: 0, supplies: "Coil brush, vacuum" },
    ],
  },
  dishwasher: {
    label: "Dishwasher", life: 10, cost: 1000, impact: "medium",
    maintenance: [{ title: "Clean filter and spray arms", days: 91, minutes: 20, cost: 5, supplies: "Dishwasher cleaner" }],
  },
  range: {
    label: "Range or oven", life: 15, cost: 1400, impact: "low",
    maintenance: [{ title: "Clean range hood filter", days: 91, minutes: 20, cost: 0, supplies: "Degreaser" }],
  },
  microwave: { label: "Microwave", life: 9, cost: 350, impact: "low", maintenance: [] },
  washer: {
    label: "Washing machine", life: 10, cost: 1000, impact: "medium",
    maintenance: [
      { title: "Run a cleaning cycle", days: 60, minutes: 10, cost: 3, supplies: "Washer cleaner" },
      { title: "Check hoses for bulges or leaks", days: 182, minutes: 10, cost: 0 },
    ],
  },
  dryer: {
    label: "Dryer", life: 13, cost: 900, impact: "low",
    maintenance: [{ title: "Clean the vent duct (fire risk)", days: 365, minutes: 60, cost: 0, supplies: "Vent brush kit" }],
  },
  water_heater: {
    label: "Water heater (tank)", life: 11, cost: 1900, impact: "high",
    maintenance: [
      { title: "Flush tank sediment", days: 365, minutes: 60, cost: 0, supplies: "Garden hose, bucket" },
      { title: "Check the anode rod", days: 1095, minutes: 60, cost: 40, supplies: "Anode rod, socket wrench" },
    ],
  },
  water_heater_tankless: {
    label: "Water heater (tankless)", life: 20, cost: 3500, impact: "high",
    maintenance: [{ title: "Descale", days: 365, minutes: 90, cost: 25, supplies: "Descaling kit" }],
  },
  furnace: {
    label: "Furnace", life: 18, cost: 5000, impact: "high",
    maintenance: [
      { title: "Replace air filter", days: 91, minutes: 10, cost: 20, supplies: "Air filter (check size)" },
      { title: "Professional tune-up", days: 365, minutes: 30, cost: 150 },
    ],
  },
  boiler: {
    label: "Boiler", life: 20, cost: 8000, impact: "high",
    maintenance: [
      { title: "Check the pressure gauge", days: 91, minutes: 5, cost: 0 },
      { title: "Professional service", days: 365, minutes: 30, cost: 200 },
    ],
  },
  radiators: {
    label: "Radiators", life: 50, cost: 4000, impact: "medium",
    maintenance: [{ title: "Bleed or check valves before winter", days: 365, minutes: 45, cost: 5, supplies: "Radiator key" }],
  },
  air_conditioner: {
    label: "Central air conditioner", life: 15, cost: 6000, impact: "high",
    maintenance: [
      { title: "Clear debris and rinse outdoor coils", days: 365, minutes: 45, cost: 0, supplies: "Garden hose" },
      { title: "Clear the condensate drain", days: 182, minutes: 20, cost: 5, supplies: "Vinegar" },
    ],
  },
  heat_pump: {
    label: "Heat pump", life: 15, cost: 9000, impact: "high",
    maintenance: [
      { title: "Replace air filter", days: 91, minutes: 10, cost: 20, supplies: "Air filter (check size)" },
      { title: "Professional tune-up", days: 365, minutes: 30, cost: 150 },
    ],
  },
  mini_split: {
    label: "Mini-split", life: 15, cost: 4500, impact: "medium",
    maintenance: [
      { title: "Wash the air filters", days: 60, minutes: 15, cost: 0 },
      { title: "Professional cleaning", days: 730, minutes: 30, cost: 200 },
    ],
  },
  chimney: {
    label: "Fireplace and chimney", life: 75, cost: 8000, impact: "medium",
    maintenance: [{ title: "Have the chimney swept and inspected (fire risk)", days: 365, minutes: 30, cost: 250 }],
  },
  exterior_paint: {
    label: "Exterior paint", life: 9, cost: 9000, impact: "medium",
    maintenance: [{ title: "Look for peeling paint and bare wood", days: 365, minutes: 20, cost: 0 }],
  },
  electrical_panel: { label: "Electrical panel", life: 40, cost: 3000, impact: "high", maintenance: [] },
  ev_charger: { label: "EV charger", life: 10, cost: 1200, impact: "low", maintenance: [] },
  garbage_disposal: { label: "Garbage disposal", life: 12, cost: 350, impact: "low", maintenance: [] },
  roof: {
    label: "Roof (asphalt shingle)", life: 22, cost: 12000, impact: "high",
    maintenance: [
      { title: "Clean gutters", days: 182, minutes: 120, cost: 0, supplies: "Ladder, gloves" },
      { title: "Inspect roof from the ground", days: 365, minutes: 20, cost: 0, supplies: "Binoculars" },
    ],
  },
  sump_pump: {
    label: "Sump pump", life: 10, cost: 900, impact: "high",
    maintenance: [{ title: "Test by pouring in water", days: 91, minutes: 10, cost: 0, supplies: "Bucket of water" }],
  },
  smoke_detector: {
    label: "Smoke or CO detector", life: 10, cost: 40, impact: "high",
    maintenance: [
      { title: "Press the test button", days: 30, minutes: 2, cost: 0 },
      { title: "Replace batteries", days: 365, minutes: 5, cost: 5, supplies: "Batteries (skip if sealed)" },
    ],
  },
  water_filter: {
    label: "Water filter system", life: 15, cost: 400, impact: "low",
    maintenance: [{ title: "Replace filter cartridge", days: 182, minutes: 15, cost: 60, supplies: "Filter cartridge" }],
  },
  water_softener: {
    label: "Water softener", life: 12, cost: 1800, impact: "low",
    maintenance: [{ title: "Refill salt", days: 60, minutes: 10, cost: 10, supplies: "Softener salt" }],
  },
  garage_door: {
    label: "Garage door opener", life: 13, cost: 500, impact: "low",
    maintenance: [{ title: "Lubricate and test auto-reverse", days: 182, minutes: 20, cost: 5, supplies: "Garage door lubricant" }],
  },
  windows: { label: "Windows", life: 25, cost: 10000, impact: "medium", maintenance: [{ title: "Check caulk and seals", days: 365, minutes: 45, cost: 15, supplies: "Exterior caulk" }] },
  deck: { label: "Deck", life: 20, cost: 9000, impact: "medium", maintenance: [{ title: "Clean, inspect and reseal", days: 730, minutes: 360, cost: 120, supplies: "Deck cleaner, sealer" }] },
  septic: { label: "Septic system", life: 30, cost: 9000, impact: "high", maintenance: [{ title: "Have the tank pumped", days: 1277, minutes: 30, cost: 450 }] },
  other: { label: "Something else", life: 15, cost: 500, impact: "low", maintenance: [] },
} satisfies Record<string, AssetKind>;

export type AssetKindKey = keyof typeof kinds;
export const CATALOG: Record<AssetKindKey, AssetKind> = kinds;
export const ASSET_KINDS = Object.keys(kinds) as [AssetKindKey, ...AssetKindKey[]];

export function kindOf(key: string): AssetKind {
  return CATALOG[key as AssetKindKey] ?? CATALOG.other;
}
