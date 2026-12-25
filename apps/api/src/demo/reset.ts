import { createDatabase, readEnv } from "@prudent/db";
import { rebuildDatabase, seed } from "@prudent/db/setup";
import { createStorage } from "@prudent/storage";
import { loadConfig } from "../config";
import { runDemoSeed } from "./demo-app";

// Wipes the whole database, so it refuses unless asked for in so many words.
async function main(): Promise<void> {
  if (process.env.ALLOW_DEMO_RESET !== "true") {
    throw new Error(
      "demo:reset deletes every row in DATABASE_URL. Set ALLOW_DEMO_RESET=true to run it.",
    );
  }
  const config = loadConfig();
  const { SEED_PASSWORD } = readEnv("SEED_PASSWORD");
  await rebuildDatabase(config.databaseUrl);
  const { db, pool } = createDatabase(config.databaseUrl);
  try {
    await seed(db, SEED_PASSWORD);
  } finally {
    await pool.end();
  }
  // Evidence from the old rows would otherwise stay on disk or in the bucket
  // with nothing pointing at it.
  await createStorage(config.storage).removeAll();
  await runDemoSeed();
}

main()
  .then(() => console.log("Database rebuilt with demo data."))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
