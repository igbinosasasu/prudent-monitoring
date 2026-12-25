import { defineConfig, devices } from "@playwright/test";
import { apiEnvironment, E2E, WEB_URL } from "./environment";

export default defineConfig({
  testDir: "./tests",
  globalSetup: "./global-setup.ts",
  // One flow that builds on itself, so it runs in order on one worker.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: WEB_URL,
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  webServer: [
    {
      command: "node dist/main.js",
      cwd: "../api",
      env: apiEnvironment(),
      url: `http://localhost:${E2E.apiPort}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      // Its own build folder, because the API address is fixed at build time.
      command: `pnpm exec next build && pnpm exec next start --port ${E2E.webPort}`,
      cwd: "../web",
      env: {
        API_URL: `http://localhost:${E2E.apiPort}`,
        NEXT_DIST_DIR: ".next-e2e",
      },
      url: `${WEB_URL}/login`,
      reuseExistingServer: false,
      timeout: 300_000,
    },
  ],
});
