import { resolve } from "node:path";

// The end-to-end run owns its database, ports and files, so it can wipe them
// freely and never touches a developer's data or running servers.
export const E2E = {
  databaseUrl:
    process.env.E2E_DATABASE_URL ??
    "postgres://postgres:postgres@localhost:5433/prudent_e2e",
  apiPort: 3301,
  webPort: 3300,
  // Only for this throwaway database; never the demo password.
  password: "e2e-only-password-2026",
  storageDir: resolve(__dirname, ".e2e-storage"),
};

export const WEB_URL = `http://localhost:${E2E.webPort}`;

/** What the API and the reset read, pointed at the end-to-end database. */
export function apiEnvironment(): Record<string, string> {
  return {
    DATABASE_URL: E2E.databaseUrl,
    PORT: String(E2E.apiPort),
    WEB_ORIGIN: WEB_URL,
    BETTER_AUTH_SECRET: "e2e-only-secret-not-for-any-deployment-0123",
    STORAGE_DRIVER: "local",
    STORAGE_DIR: E2E.storageDir,
    SEED_PASSWORD: E2E.password,
    // Every outside call goes to a closed local port, so each run proves the
    // flow works while the price services are down.
    NODE_USE_ENV_PROXY: "1",
    HTTPS_PROXY: "http://127.0.0.1:9",
    HTTP_PROXY: "http://127.0.0.1:9",
  };
}
