import { describe, expect, it } from "vitest";
import { buildReminder } from "@/lib/home/reminder";

const TODAY = "2026-12-25";
const filter = { title: "Water filter", next_due_on: TODAY };

describe("buildReminder", () => {
  it("announces a job on the day it comes due, once", () => {
    expect(buildReminder([filter], [], null, TODAY)?.title).toBe("1 job due at home");
    expect(buildReminder([filter], [], TODAY, "2026-12-26")).toBeNull();
  });
  it("catches up after missed days", () => {
    expect(buildReminder([filter], [], "2026-12-20", "2026-12-27")).not.toBeNull();
  });
  it("warns two days before food expires", () => {
    const milk = { name: "Milk", expiration_date: "2026-12-27" };
    expect(buildReminder([], [milk], null, TODAY)).toMatchObject({ body: "Expiring: Milk", url: "/inventory" });
    expect(buildReminder([], [milk], "2026-12-25", "2026-12-26")).toBeNull();
  });
});
