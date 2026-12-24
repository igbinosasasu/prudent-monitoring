import type { Database, DatabaseExecutor } from "@prudent/db";
import { sql } from "drizzle-orm";

/**
 * Runs `work` only if no other API instance is running the same job, holding a
 * Postgres advisory lock until it finishes. Returns null without running when
 * another instance holds the lock. Any fixed number works as the key; it only
 * has to be the same in every instance.
 */
export function runAlone<T>(
  db: Database,
  lockKey: number,
  work: (executor: DatabaseExecutor) => Promise<T>,
): Promise<T | null> {
  return db.transaction(async (tx) => {
    // Held until this transaction ends; a second instance skips the run.
    const { rows } = await tx.execute<{ locked: boolean }>(
      sql`select pg_try_advisory_xact_lock(${lockKey}) as locked`,
    );
    if (!rows[0]?.locked) return null;
    return work(tx);
  });
}
