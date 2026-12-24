import { existsSync } from "node:fs";
import { resolve } from "node:path";

// The repository root, from both src and dist.
const envFile = resolve(__dirname, "../../../.env");

type DatabaseVariable = "DATABASE_URL" | "TEST_DATABASE_URL";

// Hosts such as Railway have no .env file and set real variables, which
// loadEnvFile never overrides.
export function readEnv<Name extends DatabaseVariable>(
  ...names: Name[]
): Record<Name, string> {
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const missing = names.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    const plural = missing.length > 1;
    throw new Error(
      `Missing environment variable${plural ? "s" : ""}: ${missing.join(", ")}. ` +
        "Run `pnpm bootstrap` to create .env from .env.example, or set " +
        `${plural ? "them" : "it"} in the environment.`,
    );
  }
  return Object.fromEntries(
    names.map((name) => [name, process.env[name]]),
  ) as Record<Name, string>;
}
