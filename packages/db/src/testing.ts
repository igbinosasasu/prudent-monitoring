import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { DatabaseError, Pool, type PoolClient } from "pg";
import { readEnv } from "./env.js";
import { runMigrations } from "./migrations.js";
import * as schema from "./schema/index.js";

export { seed } from "./seed.js";

// Shared by the database tests and the API tests, so both use one guard and
// one way to rebuild the database. Never imported by application code.

const TEST_DATABASE_NAME = "prudent_test";

// The test run drops the whole schema, so it must never reach a database that
// holds anything worth keeping.
export function testDatabaseUrl(): string {
  const { TEST_DATABASE_URL } = readEnv("TEST_DATABASE_URL");
  const name = decodeURIComponent(new URL(TEST_DATABASE_URL).pathname.slice(1));
  if (name !== TEST_DATABASE_NAME) {
    throw new Error(
      `Refusing to run database tests against "${name}". TEST_DATABASE_URL must name ${TEST_DATABASE_NAME}, because the tests wipe it.`,
    );
  }
  return TEST_DATABASE_URL;
}

// Starting from an empty schema each run proves the migrations build the
// whole database, not just the latest step.
export async function rebuildTestDatabase(): Promise<void> {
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

export function openTestPool(): Pool {
  return new Pool({ connectionString: testDatabaseUrl() });
}

function connect(client: PoolClient) {
  return drizzle({ client, schema, casing: "snake_case" });
}

export type TestDatabase = ReturnType<typeof connect>;

// The ledger triggers block TRUNCATE, so tests cannot empty tables afterwards.
// Each test runs inside a transaction that is always rolled back instead.
export async function inRolledBackTransaction(
  pool: Pool,
  test: (db: TestDatabase) => Promise<void>,
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await test(connect(client));
  } finally {
    await client.query("rollback");
    client.release();
  }
}

/**
 * Runs a statement the database is expected to refuse and returns the error.
 * A savepoint keeps the surrounding transaction usable afterwards.
 */
export async function refusal(
  db: TestDatabase,
  attempt: () => PromiseLike<unknown>,
): Promise<DatabaseError> {
  await db.execute(sql`savepoint attempt`);
  let refused: DatabaseError | null = null;
  try {
    await attempt();
  } catch (error) {
    const cause = error instanceof Error ? error.cause : undefined;
    if (error instanceof DatabaseError) refused = error;
    else if (cause instanceof DatabaseError) refused = cause;
    else throw error;
  }
  await db.execute(sql`rollback to savepoint attempt`);
  if (refused === null) {
    throw new Error("Expected the database to refuse the statement");
  }
  return refused;
}
