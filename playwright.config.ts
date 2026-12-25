import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    // For machines with their own Chromium, such as cloud sandboxes.
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: {
    command: "pnpm start",
    url: "http://localhost:3000/sign-in",
    reuseExistingServer: true,
  },
  projects: [
    { name: "iphone-15", use: { ...devices["iPhone 15"] } },
    { name: "pixel-8",   use: { ...devices["Pixel 7"] } },
  ],
});
