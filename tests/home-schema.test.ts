import { describe, expect, it } from "vitest";
import { AssetUpdate, ProjectUpdate, PushSubscriptionBody } from "@/lib/schemas/home";

describe("updates", () => {
  it("never fill in defaults for fields that weren't sent", () => {
    expect(ProjectUpdate.parse({ status: "done" })).toEqual({ status: "done" });
    expect(AssetUpdate.parse({ condition: "poor" })).toEqual({ condition: "poor" });
    expect(AssetUpdate.parse({ notes: null })).toEqual({ notes: null });
  });
});

describe("push endpoints", () => {
  const keys = { p256dh: "x".repeat(40), auth: "y".repeat(20) };
  const ok = (endpoint: string) => PushSubscriptionBody.safeParse({ endpoint, keys }).success;
  it("accepts real push services only", () => {
    expect(ok("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(ok("https://web.push.apple.com/abc")).toBe(true);
    for (const bad of ["https://169.254.169.254/latest", "http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.test/x", "https://evilpush.apple.com.test/", "https://fcm.googleapis.com:8443/x"])
      expect(ok(bad), bad).toBe(false);
  });
});
