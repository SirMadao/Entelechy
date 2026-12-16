import { defineConfig, devices } from "@playwright/test";

/**
 * Whole-flow tests against the real Worker (wrangler dev, local D1) serving
 * the built app. Run with `npm run e2e` after `npm run build`.
 */
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  use: {
    baseURL: "http://localhost:8788",
    trace: "off",
    // Lets a machine with its own Chromium build run these (set PW_CHROMIUM_PATH).
    ...(process.env.PW_CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH } } : {}),
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "iphone", use: { ...devices["iPhone 15"], browserName: "chromium" } },
  ],
  workers: 1,
  webServer: {
    command: "npx wrangler d1 migrations apply entelechy --local --persist-to .wrangler/e2e && npx wrangler dev --port 8788 --persist-to .wrangler/e2e --var PAIRING_PASSPHRASE:e2e-pass",
    url: "http://localhost:8788/api/health",
    reuseExistingServer: false,
    timeout: 60_000,
    env: { WRANGLER_SEND_METRICS: "false" },
  },
});
