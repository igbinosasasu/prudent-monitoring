import { NestFactory } from "@nestjs/core";
import { AppModule } from "../app.module";
import { loadConfig } from "../config";
import { seedDemo } from "./demo-data";

/** Runs the demo against the configured database, in process, with no HTTP server. */
export async function runDemoSeed(): Promise<void> {
  const config = loadConfig();
  const app = await NestFactory.createApplicationContext(
    // No timer: the seed evaluates risks as each step happens.
    AppModule.forRoot({
      ...config,
      // A script, like the seed it runs after, so no statement limit.
      databaseLimits: null,
      riskCheckIntervalMs: null,
      marketRefreshIntervalMs: null,
    }),
    { logger: ["error", "warn"] },
  );
  try {
    await seedDemo(app);
  } finally {
    await app.close();
  }
}
