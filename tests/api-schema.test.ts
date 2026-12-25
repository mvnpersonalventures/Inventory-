import { describe, it, expect } from "vitest";
import { ScanRequest, NewItemRequest } from "@/lib/schemas/api";

describe("API request schemas", () => {
  it("scan request requires uuid area and at least one path", () => {
    expect(ScanRequest.safeParse({ area_id: "not-uuid", photo_paths: ["x"] }).success).toBe(false);
    expect(ScanRequest.safeParse({ area_id: "00000000-0000-4000-8000-000000000001", photo_paths: [] }).success).toBe(false);
    expect(
      ScanRequest.safeParse({
        area_id: "00000000-0000-4000-8000-000000000001",
        photo_paths: ["a/b/c.jpg"],
      }).success,
    ).toBe(true);
  });

  it("scan request rejects more than 12 photos", () => {
    expect(
      ScanRequest.safeParse({
        area_id: "00000000-0000-4000-8000-000000000001",
        photo_paths: new Array(13).fill("a/b/c.jpg"),
      }).success,
    ).toBe(false);
  });

  it("new item rejects names over 120 chars", () => {
    const big = "x".repeat(121);
    expect(
      NewItemRequest.safeParse({ area_id: "00000000-0000-4000-8000-000000000001", name: big }).success,
    ).toBe(false);
  });
});
