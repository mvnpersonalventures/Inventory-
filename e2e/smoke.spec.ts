import { test, expect } from "@playwright/test";

// Smoke: unauth visitors are bounced to /sign-in.
test("redirects to sign-in when unauthenticated", async ({ page }) => {
  const res = await page.goto("/");
  expect(page.url()).toContain("/sign-in");
  expect(res?.ok()).toBeTruthy();
  await expect(page.getByRole("heading", { name: "Home Inventory" })).toBeVisible();
});

// CSP smoke: no inline-script violations on the sign-in page.
test("sign-in page renders without CSP violations", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" && /Content Security Policy/i.test(msg.text())) {
      violations.push(msg.text());
    }
  });
  await page.goto("/sign-in");
  await page.waitForLoadState("networkidle");
  expect(violations, violations.join("\n")).toHaveLength(0);
});
