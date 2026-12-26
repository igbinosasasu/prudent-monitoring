import { readEnv, type ConnectionLimits } from "@prudent/db";
import { storageConfigFrom, type StorageConfig } from "@prudent/storage";

export interface AppConfig {
  databaseUrl: string;
  /** Time limits on the request pool; null for none, as scripts need. */
  databaseLimits: ConnectionLimits | null;
  betterAuthSecret: string;
  /** The web app's origin. The browser only ever sees this one. */
  webOrigin: string;
  port: number;
  /** The header the deployment's proxy sets to the caller's address. */
  clientIpHeader: string;
  /** Where evidence files are kept. */
  storage: StorageConfig;
  /** How often risks are re-checked for every active transaction; null for never. */
  riskCheckIntervalMs: number | null;
  /** How often prices are checked for being more than a day old; null for never. */
  marketRefreshIntervalMs: number | null;
}

const SECRET_MINIMUM_LENGTH = 32;

// A request should never wait long on the database, and a transaction left
// open by a stuck request should not hold its locks for ever.
export const API_CONNECTION_LIMITS: ConnectionLimits = {
  connectMs: 10_000,
  statementMs: 15_000,
  idleInTransactionMs: 30_000,
};

/** Reads and checks every setting once, at startup, naming anything wrong. */
export function loadConfig(): AppConfig {
  const env = readEnv(
    "DATABASE_URL",
    "BETTER_AUTH_SECRET",
    "WEB_ORIGIN",
    "PORT",
  );
  const problems: string[] = [];

  if (env.BETTER_AUTH_SECRET.length < SECRET_MINIMUM_LENGTH) {
    problems.push(
      `BETTER_AUTH_SECRET must be at least ${SECRET_MINIMUM_LENGTH} characters`,
    );
  }

  const webOrigin = URL.canParse(env.WEB_ORIGIN)
    ? new URL(env.WEB_ORIGIN).origin
    : null;
  if (webOrigin === null || webOrigin !== env.WEB_ORIGIN.replace(/\/$/, "")) {
    problems.push(
      "WEB_ORIGIN must be an origin such as https://app.example.com, with no path",
    );
  }

  const port = Number(env.PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    problems.push("PORT must be a whole number from 1 to 65535");
  }

  let storage: StorageConfig | null = null;
  try {
    storage = storageConfigFrom(process.env);
  } catch (error) {
    // Reported with every other problem below, so one start names them all.
    problems.push(
      error instanceof Error ? error.message.replace(/\.$/, "") : String(error),
    );
  }

  if (problems.length > 0 || webOrigin === null || storage === null) {
    throw new Error(`Invalid configuration: ${problems.join("; ")}.`);
  }

  return {
    databaseUrl: env.DATABASE_URL,
    databaseLimits: API_CONNECTION_LIMITS,
    betterAuthSecret: env.BETTER_AUTH_SECRET,
    webOrigin,
    port,
    // Which header to trust depends on the proxy in front of the API, which
    // is settled at deployment.
    clientIpHeader: process.env.CLIENT_IP_HEADER ?? "x-forwarded-for",
    storage,
    riskCheckIntervalMs: 60 * 60 * 1000,
    marketRefreshIntervalMs: 60 * 60 * 1000,
  };
}
