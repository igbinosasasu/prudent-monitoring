import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import pg from "pg";
import { apiEnvironment, E2E } from "./environment";

const API_DIR = resolve(__dirname, "../api");

// Creates the database on first use, then rebuilds it with the demo data, so
// every run starts from the same known state.
export default async function globalSetup(): Promise<void> {
  const url = new URL(E2E.databaseUrl);
  const name = url.pathname.slice(1);
  if (name !== "prudent_e2e") {
    throw new Error(
      `The end-to-end run wipes its database, so it must be called prudent_e2e, not ${name}.`,
    );
  }
  url.pathname = "/postgres";
  const admin = new pg.Client({ connectionString: url.toString() });
  await admin.connect();
  try {
    const found = await admin.query(
      "select 1 from pg_database where datname = $1",
      [name],
    );
    if (found.rowCount === 0) await admin.query(`create database ${name}`);
  } finally {
    await admin.end();
  }
  execFileSync("node", ["dist/demo/reset.js"], {
    cwd: API_DIR,
    env: { ...process.env, ...apiEnvironment(), ALLOW_DEMO_RESET: "true" },
    stdio: "inherit",
  });
}
