import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema/index.js";

/**
 * Time limits for a pool that serves requests. Migrations, the seed and the
 * demo reset pass none, because a long migration is legitimate.
 */
export interface ConnectionLimits {
  connectMs: number;
  statementMs: number;
  idleInTransactionMs: number;
}

export function createDatabase(
  connectionString: string,
  limits?: ConnectionLimits,
) {
  const pool = new Pool({
    connectionString,
    ...(limits && {
      connectionTimeoutMillis: limits.connectMs,
      statement_timeout: limits.statementMs,
      idle_in_transaction_session_timeout: limits.idleInTransactionMs,
    }),
  });
  const db = drizzle({ client: pool, schema, casing: "snake_case" });
  return { db, pool };
}

export type Database = ReturnType<typeof createDatabase>["db"];

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Either the database or an open transaction on it. */
export type DatabaseExecutor = Database | Transaction;
