import { describe, expect, it } from "vitest";
import { expectedSpend, forecast } from "@/lib/home/forecast";
import { generateHouse, overlaps, rotate } from "@/lib/home/layout";
import { fitTime, sortWork, type WorkItem } from "@/lib/home/planner";
import { dueLabel, todayIn } from "@/lib/dates";
import { estimateCostUsd } from "@/lib/pricing";

const TODAY = "2026-12-25";
const heater = (installed_on: string | null, condition = "good") => ({
  kind: "water_heater", installed_on, condition, life_years: null, replacement_cost: null,
});

describe("forecast", () => {
  it("needs an install date", () => expect(forecast(heater(null), TODAY)).toBeNull());

  it("raises risk with age and poor condition", () => {
    const fresh = forecast(heater("2025-12-25"), TODAY)!;
    const old = forecast(heater("2014-12-25"), TODAY)!;
    const worn = forecast(heater("2014-12-25", "poor"), TODAY)!;
    expect(fresh.level).toBe("low");
    expect(old.level).toBe("high");
    expect(worn.risk12m).toBeGreaterThan(old.risk12m);
  });

  it("puts a new unit's likely failure near its typical life", () => {
    const f = forecast(heater(TODAY), TODAY)!;
    expect(f.likely > "2037-06-01" && f.likely < "2038-06-01").toBe(true);
    expect(f.earliest < f.likely && f.likely < f.latest).toBe(true);
  });

  it("never predicts a date in the past for something still running", () => {
    const f = forecast(heater("1990-01-01"), TODAY)!;
    expect(f.earliest >= TODAY).toBe(true);
    expect(f.risk12m).toBeLessThanOrEqual(1);
  });

  it("counts only replacements expected inside the window", () => {
    expect(expectedSpend([heater("2012-01-01"), heater(TODAY)], TODAY, 5)).toBe(1900);
  });
});

describe("generateHouse", () => {
  it("tiles every reasonable house without overlaps or slivers", () => {
    for (const floors of [1, 2, 3])
      for (const bedrooms of [0, 1, 3, 6])
        for (const bathrooms of [1, 2, 5])
          for (const square_feet of [500, 1800, 6000]) {
            const rooms = generateHouse({ square_feet, floors, bedrooms, bathrooms, garage: true, basement: true, attic: true });
            expect(new Set(rooms.map((r) => r.name)).size).toBe(rooms.length);
            for (const r of rooms) expect(Math.min(r.w, r.d), JSON.stringify(r)).toBeGreaterThanOrEqual(2);
            for (const [i, a] of rooms.entries())
              for (const b of rooms.slice(i + 1))
                if (a.floor === b.floor) expect(overlaps(a, b), `${a.name}/${b.name} ${square_feet}/${floors}/${bedrooms}/${bathrooms}`).toBe(false);
          }
  });

  it("returns to the start after four turns", () => {
    const room = { x: 3, y: 5, w: 10, d: 7 };
    expect(rotate(room, { w: 40, d: 30 }, 4)).toEqual(room);
  });
});

describe("planner", () => {
  const w = (id: string, minutes: number | null, due: string | null, priority = 2): WorkItem => ({
    id, minutes, due, priority, source: "maintenance", title: id, place: null, cost: null,
  });
  it("puts overdue work first and fills only the time available", () => {
    const work = [w("later", 30, "2027-01-20"), w("overdue", 60, "2026-12-01"), w("big", 300, "2026-12-02"), w("soon", 45, "2026-12-28"), w("unknown", null, "2026-12-01")];
    expect(sortWork(work, TODAY)[0]!.due! < TODAY).toBe(true);
    expect(fitTime(work, 120, TODAY).map((x) => x.id)).toEqual(["overdue", "soon"]);
  });
  it("leaves upkeep that is months away alone", () => {
    expect(fitTime([w("far", 10, "2027-06-01")], 120, TODAY)).toEqual([]);
  });
});

describe("dates", () => {
  it("uses the household's day, not the server's", () => {
    expect(todayIn("America/Los_Angeles", new Date("2026-12-26T03:00:00Z"))).toBe(TODAY);
    expect(todayIn("not/a-zone", new Date("2026-12-25T03:00:00Z"))).toBe(TODAY);
  });
  it("labels due dates", () => {
    expect(dueLabel("2026-12-20", TODAY)).toBe("5 days overdue");
    expect(dueLabel(TODAY, TODAY)).toBe("Due today");
  });
});

describe("estimateCostUsd", () => {
  const M = 1_000_000;
  it("adds cache reads and writes to uncached input", () => {
    expect(estimateCostUsd("claude-sonnet-4-6", { input_tokens: M, output_tokens: M, cache_read_input_tokens: M, cache_creation_input_tokens: M })).toBeCloseTo(3 + 15 + 0.3 + 3.75);
  });
  it("never treats an unknown model as free", () => {
    expect(estimateCostUsd("claude-future-9", { input_tokens: M, output_tokens: 0 })).toBeGreaterThan(5);
  });
});
