import type { NestExpressApplication } from "@nestjs/platform-express";
import { createDatabase } from "@prudent/db";
import {
  rebuildTestDatabase,
  seed,
  testDatabaseUrl,
} from "@prudent/db/testing";
import request from "supertest";
import type { App } from "supertest/types";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedDemo } from "../dist/demo/demo-data.js";
import setup from "./global-setup";
import { signIn, startTestApp, TEST_PASSWORD, WEB_ORIGIN } from "./test-app";

let app: NestExpressApplication;
let server: App;
const MILLION = 1_000_000 * 100;

// The demo starts from an empty database, so this file empties the shared
// one and puts the other files' fixtures back when it is done.
beforeAll(async () => {
  await rebuildTestDatabase();
  const { db, pool } = createDatabase(testDatabaseUrl());
  try {
    await seed(db, TEST_PASSWORD);
  } finally {
    await pool.end();
  }
  app = await startTestApp();
  server = app.getHttpServer();
  await seedDemo(app);
});

afterAll(async () => {
  await app.close();
  await setup();
});

async function portfolioOf(email: string) {
  const response = await request(server)
    .get("/api/portfolio")
    .set("origin", WEB_ORIGIN)
    .set("cookie", await signIn(server, email));
  expect(response.status).toBe(200);
  return response.body;
}

describe("demo data", () => {
  it("gives Investor A 130m and Investor B 50m outstanding", async () => {
    const investorA = await portfolioOf("investor.a@capital.example");
    expect(investorA.principalKobo).toBe(150 * MILLION);
    expect(investorA.repaidKobo).toBe(20 * MILLION);
    expect(investorA.outstandingPrincipalKobo).toBe(130 * MILLION);
    const investorB = await portfolioOf("investor.b@capital.example");
    expect(investorB.outstandingPrincipalKobo).toBe(50 * MILLION);
  });

  it("raises Alpha's alert from the rule, naming 100 t, 80 t and 10%", async () => {
    const prudent = await portfolioOf("analyst@prudent.example");
    expect(prudent.openAlerts).toBe(1);
    const alerts = await request(server)
      .get("/api/alerts")
      .set("origin", WEB_ORIGIN)
      .set("cookie", await signIn(server, "investor.a@capital.example"));
    expect(alerts.body).toHaveLength(1);
    const [alert] = alerts.body;
    expect(alert.transaction.title).toBe("Alpha sesame, harvest season");
    expect(alert.figures).toEqual({
      kind: "procurement_shortfall",
      plannedVolumeKg: 100_000,
      procuredVolumeKg: 80_000,
      shortfallBps: 2_000,
      thresholdBps: 1_000,
    });
    expect(alert.recommendations).toHaveLength(1);
  });
});
