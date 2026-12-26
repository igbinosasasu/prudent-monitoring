import { defineConfig, devices } from "@playwright/test";
import { apiEnvironment, E2E, WEB_URL } from "./environment";

export default defineConfig({
  testDir: "./tests",
  globalSetup: "./global-setup.ts",
  // One worker: the files share one database and one sign-in limit.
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
  // Signs each person in once and saves the session, so the files stay under
  // the limit of 10 sign-ins a minute. It runs before any file, alone or not.
  projects: [
    { name: "sessions", testMatch: /auth\.setup\.ts$/ },
    { name: "chromium", dependencies: ["sessions"] },
  ],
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
