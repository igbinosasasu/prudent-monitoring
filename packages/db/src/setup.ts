import { Pool } from "pg";
import { runMigrations } from "./migrations.js";

export { seed } from "./seed.js";

/**
 * Drops every table and applies the migrations from the start. Callers decide
 * whether the database may be wiped: the tests only touch prudent_test, and
 * the demo reset requires ALLOW_DEMO_RESET.
 */
export async function rebuildDatabase(url: string): Promise<void> {
  const pool = new Pool({ connectionString: url });
  try {
    await pool.query(
      "drop schema if exists drizzle cascade; drop schema if exists public cascade; create schema public;",
    );
  } finally {
    await pool.end();
  }
  await runMigrations(url);
}
