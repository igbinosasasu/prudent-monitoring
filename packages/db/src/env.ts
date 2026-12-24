import { existsSync } from "node:fs";
import { resolve } from "node:path";

function loadEnvFile(): void {
  // Each app and package keeps its own .env beside its package.json, and pnpm
  // runs every script from there, so the API and the database scripts read
  // only the settings that are theirs.
  const envFile = resolve(process.cwd(), ".env");
  // Hosts such as Railway have no .env file and set real variables, which
  // loadEnvFile never overrides.
  if (existsSync(envFile)) process.loadEnvFile(envFile);
}

export function readEnv<Name extends string>(
  ...names: Name[]
): Record<Name, string> {
  loadEnvFile();
  const missing = names.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    const plural = missing.length > 1;
    throw new Error(
      `Missing environment variable${plural ? "s" : ""}: ${missing.join(", ")}. ` +
        "Run `pnpm bootstrap` to create each .env from its .env.example, or set " +
        `${plural ? "them" : "it"} in the environment.`,
    );
  }
  return Object.fromEntries(
    names.map((name) => [name, process.env[name]]),
  ) as Record<Name, string>;
}
