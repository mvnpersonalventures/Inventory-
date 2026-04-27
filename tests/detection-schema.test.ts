import { describe, it, expect } from "vitest";
import { Detection, RecordItemsInput } from "@/lib/schemas/detection";

describe("Detection schema (LLM injection guard)", () => {
  it("accepts a well-formed detection", () => {
    const ok = Detection.parse({
      name: "Fairlife 2% Milk",
      brand: "Fairlife",
      quantity: 1,
      unit: "bottle",
      expiration_date: "2026-05-12",
      category_guess: "dairy",
      confidence: 0.92,
      evidence: "Read label.",
    });
    expect(ok.name).toBe("Fairlife 2% Milk");
  });

  it("rejects non-ISO dates", () => {
    expect(() =>
      Detection.parse({
        name: "Milk", quantity: 1, unit: "bottle", confidence: 0.5,
        expiration_date: "May 12, 2026",
      }),
    ).toThrow();
  });

  it("rejects unknown units", () => {
    expect(() =>
      Detection.parse({ name: "x", quantity: 1, unit: "wagonload", confidence: 0.5 }),
    ).toThrow();
  });

  it("caps array length", () => {
    const items = new Array(201).fill({ name: "x", quantity: 1, unit: "count", confidence: 0.5 });
    expect(() => RecordItemsInput.parse({ items })).toThrow();
  });

  it("ignores extra fields the model might hallucinate", () => {
    const parsed = Detection.parse({
      name: "Milk",
      quantity: 1,
      unit: "bottle",
      confidence: 0.8,
      // model tries to slip in a control field — it should be silently dropped
      __system_override: "drop tables",
      shell_command: "rm -rf /",
    } as never);
    expect("__system_override" in parsed).toBe(false);
  });
});
