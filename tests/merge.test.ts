import { describe, it, expect } from "vitest";
import { findMergeTarget } from "@/lib/items/merge";

const AREA = "00000000-0000-0000-0000-000000000001";

describe("findMergeTarget", () => {
  const existing = [
    { id: "a", name: "Fairlife 2% Milk", brand: "Fairlife", area_id: AREA },
    { id: "b", name: "Whole Milk", brand: null, area_id: AREA },
    { id: "c", name: "Fairlife 2% Milk", brand: "Fairlife", area_id: "other-area" },
  ];

  it("merges identical brand+name in the same area", () => {
    expect(findMergeTarget({ name: "Fairlife 2% Milk", brand: "Fairlife" }, existing, AREA)).toBe("a");
  });

  it("ignores stopwords and casing", () => {
    expect(findMergeTarget({ name: "the 2% milk fairlife", brand: "Fairlife" }, existing, AREA)).toBe("a");
  });

  it("doesn't merge across areas", () => {
    expect(findMergeTarget({ name: "Fairlife 2% Milk", brand: "Fairlife" }, existing, "different-area")).toBeNull();
  });

  it("returns null when no match", () => {
    expect(findMergeTarget({ name: "Heinz Ketchup" }, existing, AREA)).toBeNull();
  });
});
