import { createDatabase } from "@prudent/db";
import {
  rebuildTestDatabase,
  seed,
  testDatabaseUrl,
} from "@prudent/db/testing";
import { createTestTransactions } from "./fixtures";
import { TEST_PASSWORD } from "./test-app";

// The same seed people use locally, so the tests sign in as real accounts,
// plus the transactions the access tests read.
export default async function setup(): Promise<void> {
  await rebuildTestDatabase();
  const { db, pool } = createDatabase(testDatabaseUrl());
  try {
    await seed(db, TEST_PASSWORD);
    await createTestTransactions(db);
  } finally {
    await pool.end();
  }
}
