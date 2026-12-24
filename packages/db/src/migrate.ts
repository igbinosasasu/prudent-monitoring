import { readEnv } from "./env.js";
import { runMigrations } from "./migrations.js";

async function main(): Promise<void> {
  const { DATABASE_URL } = readEnv("DATABASE_URL");
  await runMigrations(DATABASE_URL);
  console.log("Migrations applied");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
