import { Pool } from "pg";
import { runMigrations } from "../src/migrations.js";
import { testDatabaseUrl } from "./database.js";

// Starting from an empty schema each run proves the migrations build the
// whole database, not just the latest step.
export default async function setup(): Promise<void> {
  const url = testDatabaseUrl();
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
