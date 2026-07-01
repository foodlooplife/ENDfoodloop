import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright E2E config for FoodLoop Admin Dashboard.
 *
 * Run with:
 *   pnpm --filter @workspace/admin-dashboard exec playwright test
 *
 * Browser binaries must be installed first:
 *   pnpm --filter @workspace/admin-dashboard exec playwright install --with-deps chromium
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "list",

  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:80/admin-dashboard",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },

  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
