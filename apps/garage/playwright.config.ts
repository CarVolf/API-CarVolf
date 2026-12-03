import { defineConfig, devices } from "@playwright/test";
import { APP_PORT, BASE_URL, DB_PORT } from "./e2e/support/config";

/*
 * End-to-end tests against an isolated stack: PGlite on :5434 and `next dev` on :3100, both
 * started by scripts/e2e-server.mjs (see that file for why). Never the developer's :5433 / :6000.
 *
 *   npm run test:e2e              full run (desktop flows, permissions, a11y, 375/768 smoke)
 *   npm run test:e2e:ui           Playwright UI mode
 *   E2E_REUSE_SERVER=1 …          reuse an E2E server already running on :3100
 */
const desktop = { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } };

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./.data/e2e/test-results",
  // One worker: the tests share one PGlite database, whose socket server is single-process.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // `next dev` compiles each route on first visit, so the first hit of a page can take a while.
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never", outputFolder: "./.data/e2e/report" }]] : [["list"]],
  globalTeardown: "./e2e/support/global-teardown.ts",
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    navigationTimeout: 60_000,
    actionTimeout: 20_000,
    locale: "en-IN",
    timezoneId: "Asia/Kolkata",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/, use: desktop },
    { name: "desktop", testMatch: /(flows|permissions|a11y|keyboard)\/.*\.spec\.ts/, dependencies: ["setup"], use: desktop },
    { name: "tablet", testMatch: /responsive\.spec\.ts/, dependencies: ["setup"], use: { ...desktop, viewport: { width: 768, height: 1024 } } },
    { name: "mobile", testMatch: /responsive\.spec\.ts/, dependencies: ["setup"], use: { ...desktop, viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: "node scripts/e2e-server.mjs",
    url: `${BASE_URL}/login`,
    env: { E2E_DB_PORT: String(DB_PORT), E2E_APP_PORT: String(APP_PORT) },
    reuseExistingServer: process.env.E2E_REUSE_SERVER === "1",
    timeout: 300_000,
    stdout: "ignore",
    stderr: "pipe",
    gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
  },
});
