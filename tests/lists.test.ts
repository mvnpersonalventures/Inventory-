import { describe, expect, it } from "vitest";
import { csv } from "@/lib/csv";
import { suppliesToBuy, supplyName } from "@/lib/home/supplies";

const fridge = { id: "f", name: "Fridge", brand: "Whirlpool", model: "WRF535" };
const task = { id: "t", title: "Replace water filter", asset_id: "f", next_due_on: "2026-01-20", est_cost: 50, supplies: "Water filter for this model" };

describe("supplies", () => {
  it("names the exact model so the right part gets bought", () => {
    expect(supplyName(task, fridge)).toBe("Water filter for Whirlpool WRF535");
    expect(supplyName(task, { ...fridge, brand: null, model: null })).toBe("Water filter for Fridge");
  });
  it("offers only what is due soon, needs buying and isn't covered", () => {
    const later = { ...task, id: "l", next_due_on: "2026-06-01" };
    const tools = { ...task, id: "x", est_cost: 0, supplies: "Ladder" };
    expect(suppliesToBuy([task, later, tools], [fridge], {}, "2026-01-01").map((s) => s.task_id)).toEqual(["t"]);
    expect(suppliesToBuy([task], [fridge], { t: "have" }, "2026-01-01")).toEqual([]);
  });
});

describe("csv", () => {
  it("quotes what needs it and never lets a spreadsheet run typed text", () => {
    expect(csv(["Name", "Qty"], [['6" pan, big', 2], ["=HYPERLINK(1)", null], ["-5 batteries", -5]]))
      .toBe('\uFEFFName,Qty\r\n"6"" pan, big",2\r\n\'=HYPERLINK(1),\r\n\'-5 batteries,-5\r\n');
  });
});
