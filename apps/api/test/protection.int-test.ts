import type { NestExpressApplication } from "@nestjs/platform-express";
import { createDatabase } from "@prudent/db";
import { testDatabaseUrl } from "@prudent/db/testing";
import { sql } from "drizzle-orm";
import request from "supertest";
import type { App } from "supertest/types";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { DatabaseConnection } from "../dist/database.connection.js";
import { signIn, startTestApp, testConfig, WEB_ORIGIN } from "./test-app";

const EVIL = "https://evil.example";
const UNEXPECTED =
  "Something went wrong on our side. Try again, and tell Prudent if it keeps happening.";

let app: NestExpressApplication;
let server: App;
const scripts = createDatabase(testDatabaseUrl());

beforeAll(async () => {
  app = await startTestApp();
  server = app.getHttpServer();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(async () => {
  await app.close();
  await scripts.pool.end();
});

describe("API docs", () => {
  it("serves the page and the generated document under /api/docs", async () => {
    const page = await request(server).get("/api/docs/");
    expect(page.status).toBe(200);
    expect(page.text).toContain("swagger-ui");

    const document = await request(server).get("/api/docs/openapi.json");
    expect(document.status).toBe(200);
    expect(document.body.servers).toEqual([{ url: "/" }]);
    const operations = Object.values<object>(document.body.paths).flatMap(
      (path) => Object.keys(path),
    );
    expect(operations).toHaveLength(44);
  });
});

describe("health check", () => {
  it("says ok when the database answers", async () => {
    const response = await request(server).get("/api/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  it("answers 503 in the usual error shape when the database is down", async () => {
    // Nothing listens on port 1, so every connection is refused.
    const down = await startTestApp({
      ...testConfig(),
      databaseUrl: "postgres://postgres:postgres@127.0.0.1:1/none",
    });
    try {
      const response = await request(down.getHttpServer()).get("/api/health");
      expect(response.status).toBe(503);
      expect(response.body).toEqual({
        statusCode: 503,
        error: "Service Unavailable",
        message: "The database cannot be reached.",
      });
    } finally {
      await down.close();
    }
  });
});

describe("database time limits", () => {
  it("applies the statement limit to the API's pool only", async () => {
    const api = app.get(DatabaseConnection).db;
    const { rows: apiRows } = await api.execute<{ statement_timeout: string }>(
      sql`show statement_timeout`,
    );
    expect(apiRows[0]?.statement_timeout).toBe("15s");
    // Migrations, the seed and demo:reset open the pool without limits.
    const { rows: scriptRows } = await scripts.db.execute<{
      statement_timeout: string;
    }>(sql`show statement_timeout`);
    expect(scriptRows[0]?.statement_timeout).toBe("0");
  });

  it("ends a statement over the limit and answers a plain 500 with no SQL", async () => {
    const config = testConfig();
    const strict = await startTestApp({
      ...config,
      databaseLimits: {
        connectMs: 10_000,
        statementMs: 200,
        idleInTransactionMs: 30_000,
      },
    });
    const holder = await scripts.pool.connect();
    try {
      const strictServer = strict.getHttpServer();
      const cookie = await signIn(strictServer, "analyst@prudent.example");
      // While another connection holds this lock, the list query waits on it
      // until the statement limit ends the wait.
      await holder.query("begin");
      await holder.query("lock table transactions in access exclusive mode");
      const response = await request(strictServer)
        .get("/api/transactions")
        .set("cookie", cookie);
      expect(response.status).toBe(500);
      expect(response.body).toEqual({
        statusCode: 500,
        error: "Internal Server Error",
        message: UNEXPECTED,
      });
      expect(response.text).not.toMatch(/select|statement|cancel/i);
    } finally {
      await holder.query("rollback");
      holder.release();
      await strict.close();
    }
  });
});

describe("per-person limits", () => {
  it("refuses a sixth refresh in a minute and leaves another person unaffected", async () => {
    // The outside services are never called; a failed fetch still answers 201.
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error("No outside calls in tests"))),
    );
    const limited = await startTestApp();
    try {
      const limitedServer = limited.getHttpServer();
      const refresh = (cookie: string) =>
        request(limitedServer)
          .post("/api/prices/refresh")
          .set("origin", WEB_ORIGIN)
          .set("cookie", cookie);
      const analyst = await signIn(limitedServer, "analyst@prudent.example");
      const verifier = await signIn(limitedServer, "verifier@prudent.example");

      for (let attempt = 1; attempt <= 5; attempt++) {
        expect((await refresh(analyst)).status).toBe(201);
      }
      const sixth = await refresh(analyst);
      expect(sixth.status).toBe(429);
      expect(sixth.body.error).toBe("Too Many Requests");
      expect(sixth.body.message).toMatch(
        /^You have done this too many times in a minute\. Try again in \d+ seconds?\.$/,
      );
      expect(sixth.headers["retry-after"]).toBeDefined();

      expect((await refresh(verifier)).status).toBe(201);
    } finally {
      await limited.close();
    }
  });
});

describe("CORS stays closed", () => {
  it("gives another site no permission to read a reply", async () => {
    const read = await request(server).get("/api/health").set("origin", EVIL);
    expect(read.headers["access-control-allow-origin"]).toBeUndefined();

    const preflight = await request(server)
      .options("/api/transactions")
      .set("origin", EVIL)
      .set("access-control-request-method", "POST");
    expect(preflight.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("refuses a change sent from another site", async () => {
    const cookie = await signIn(server, "analyst@prudent.example");
    const response = await request(server)
      .post("/api/transactions")
      .set("origin", EVIL)
      .set("cookie", cookie)
      .send({});
    expect(response.status).toBe(403);
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
