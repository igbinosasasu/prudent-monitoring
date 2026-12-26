import type { NestExpressApplication } from "@nestjs/platform-express";
import { auditEvents, createDatabase, session, user } from "@prudent/db";
import { testDatabaseUrl } from "@prudent/db/testing";
import { and, desc, eq } from "drizzle-orm";
import request from "supertest";
import type { App } from "supertest/types";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SERVED_AUTH_PATHS, type Auth } from "../dist/auth/auth.js";
import { AUTH } from "../dist/tokens.js";
import { AMOUNTS, REFERENCES } from "./fixtures";
import {
  signIn,
  startTestApp,
  TEST_PASSWORD,
  uniqueAddress,
  WEB_ORIGIN,
} from "./test-app";

type Summary = {
  id: string;
  reference: string;
  outstandingPrincipalKobo: number;
};

let app: NestExpressApplication;
let server: App;
const database = createDatabase(testDatabaseUrl());

beforeAll(async () => {
  app = await startTestApp();
  server = app.getHttpServer();
});

afterAll(async () => {
  await app.close();
  await database.pool.end();
});

// Other test files create transactions too; access is judged on these five.
const KNOWN = new Set<string>(Object.values(REFERENCES));

async function listAs(email: string): Promise<Summary[]> {
  const cookie = await signIn(server, email);
  const response = await request(server)
    .get("/api/transactions")
    .set("cookie", cookie);
  expect(response.status).toBe(200);
  const rows: Summary[] = response.body;
  return rows.filter((row) => KNOWN.has(row.reference));
}

async function idOf(reference: string): Promise<string> {
  const all = await listAs("analyst@prudent.example");
  const match = all.find((row) => row.reference === reference);
  if (!match) throw new Error(`No transaction ${reference}`);
  return match.id;
}

describe("signing in", () => {
  it("refuses a signed-out request with 401", async () => {
    const response = await request(server).get("/api/transactions");
    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      statusCode: 401,
      error: "Unauthorized",
      message: "Sign in to continue.",
    });
  });

  it("gives the same message for a wrong email and a wrong password", async () => {
    const attempt = (email: string) =>
      request(server)
        .post("/api/auth/sign-in/email")
        .set("origin", WEB_ORIGIN)
        .set("x-forwarded-for", uniqueAddress())
        .send({ email, password: "not-the-password" });
    const wrongPassword = await attempt("investor.a@capital.example");
    const wrongEmail = await attempt("nobody@capital.example");
    expect(wrongPassword.status).toBe(wrongEmail.status);
    expect(wrongPassword.body).toEqual(wrongEmail.body);
  });

  it("refuses an eleventh sign-in attempt within a minute", async () => {
    const address = uniqueAddress();
    const attempt = () =>
      request(server)
        .post("/api/auth/sign-in/email")
        .set("origin", WEB_ORIGIN)
        .set("x-forwarded-for", address)
        .send({ email: "investor.a@capital.example", password: "guess-guess" });
    for (let tries = 1; tries <= 10; tries += 1) {
      expect((await attempt()).status).toBe(401);
    }
    expect((await attempt()).status).toBe(429);
  });

  it("records sign-in in the audit trail without the password", async () => {
    await signIn(server, "verifier@prudent.example");
    const [account] = await database.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, "verifier@prudent.example"));
    const [event] = await database.db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.actorId, account!.id),
          eq(auditEvents.action, "auth.signed_in"),
        ),
      )
      .orderBy(desc(auditEvents.createdAt));
    expect(event).toBeDefined();
    expect(JSON.stringify(event)).not.toContain(TEST_PASSWORD);
  });

  it("does not accept the bare token from the sign-in body", async () => {
    const response = await request(server)
      .post("/api/auth/sign-in/email")
      .set("origin", WEB_ORIGIN)
      .set("x-forwarded-for", uniqueAddress())
      .send({ email: "investor.a@capital.example", password: TEST_PASSWORD });
    const token: unknown = response.body.token;
    expect(typeof token).toBe("string");
    const cookieName = (response.headers["set-cookie"]?.[0] ?? "").split(
      "=",
    )[0];

    // The real cookie is the token plus a signature made with our secret.
    const unsigned = await request(server)
      .get("/api/me")
      .set("cookie", `${cookieName}=${String(token)}`);
    const bearer = await request(server)
      .get("/api/me")
      .set("authorization", `Bearer ${String(token)}`);
    expect(unsigned.status).toBe(401);
    expect(bearer.status).toBe(401);
  });

  it("ends the session on the server at sign-out", async () => {
    const cookie = await signIn(server, "investor.b@capital.example");
    const token = cookie.split("=")[1]!.split(".")[0]!;

    const signOut = await request(server)
      .post("/api/auth/sign-out")
      .set("origin", WEB_ORIGIN)
      .set("cookie", cookie);
    expect(signOut.status).toBe(200);

    const after = await request(server).get("/api/me").set("cookie", cookie);
    expect(after.status).toBe(401);
    const rows = await database.db
      .select()
      .from(session)
      .where(eq(session.token, token));
    expect(rows).toEqual([]);
    const [event] = await database.db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.action, "auth.signed_out"));
    expect(event).toBeDefined();
  });
});

describe("auth endpoints", () => {
  it("refuses public sign-up", async () => {
    const response = await request(server)
      .post("/api/auth/sign-up/email")
      .set("origin", WEB_ORIGIN)
      .send({
        email: "new.person@capital.example",
        password: "a-long-enough-password",
        name: "New Person",
      });
    expect(response.status).toBe(404);
    const created = await database.db
      .select()
      .from(user)
      .where(eq(user.email, "new.person@capital.example"));
    expect(created).toEqual([]);
  });

  it("refuses to set a role or organisation through any auth endpoint", async () => {
    const cookie = await signIn(server, "alpha@commodities.example");
    const takeover = {
      role: "prudent_analyst",
      organisationId: null,
      organisationKind: null,
      name: "Changed",
    };
    // Every endpoint Better Auth defines, read from the library itself, so an
    // endpoint added by a future version is covered too.
    const served = new Set<string>(SERVED_AUTH_PATHS);
    const endpoints = Object.values(app.get<Auth>(AUTH).api)
      .map((endpoint) => endpoint.path)
      .filter((path): path is string => typeof path === "string");
    expect(endpoints.length).toBeGreaterThan(20);
    for (const path of endpoints.filter((path) => !served.has(path))) {
      const url = `/api/auth${path.replaceAll(/:\w+/g, "x")}`;
      for (const method of ["get", "post"] as const) {
        const response = await request(server)
          [method](url)
          .set("origin", WEB_ORIGIN)
          .set("cookie", cookie)
          .send(takeover);
        expect(response.status, `${method} ${url}`).toBe(404);
      }
    }
    // Sign-in, which is served, ignores the fields too.
    const again = await request(server)
      .post("/api/auth/sign-in/email")
      .set("origin", WEB_ORIGIN)
      .set("x-forwarded-for", uniqueAddress())
      .send({
        email: "alpha@commodities.example",
        password: TEST_PASSWORD,
        ...takeover,
      });
    expect(again.status).toBe(200);
    const me = await request(server).get("/api/me").set("cookie", cookie);
    expect(me.body).toMatchObject({
      name: "Halima Sani",
      role: "investee",
      organisationName: "Alpha Commodities",
    });
  });

  it("refuses a change from another origin", async () => {
    const cookie = await signIn(server, "horizon@trading.example");
    const response = await request(server)
      .post("/api/auth/sign-out")
      .set("origin", "https://elsewhere.example")
      .set("cookie", cookie);
    expect(response.status).toBe(403);
    const still = await request(server).get("/api/me").set("cookie", cookie);
    expect(still.status).toBe(200);
  });
});

describe("transactions", () => {
  it("shows Prudent every transaction with the total outstanding", async () => {
    const rows = await listAs("analyst@prudent.example");
    expect(rows.map((row) => row.reference)).toEqual(Object.values(REFERENCES));
    const shared = rows.find((row) => row.reference === REFERENCES.shared);
    expect(shared?.outstandingPrincipalKobo).toBe(
      AMOUNTS.sharedInvestorA + AMOUNTS.sharedInvestorB,
    );
  });

  it("gives Investor A the brief's 130m across Alpha and Horizon", async () => {
    const rows = await listAs("investor.a@capital.example");
    const brief = rows.filter(
      (row) =>
        row.reference === REFERENCES.alpha ||
        row.reference === REFERENCES.horizon,
    );
    expect(
      brief.reduce((sum, row) => sum + row.outstandingPrincipalKobo, 0),
    ).toBe(AMOUNTS.alphaOutstanding + AMOUNTS.horizonOutstanding);
  });

  it("an investor never receives another investor's name or amount", async () => {
    const cookie = await signIn(server, "investor.a@capital.example");
    const list = await request(server)
      .get("/api/transactions")
      .set("cookie", cookie);
    const listed: Summary[] = list.body;
    const shared = listed.find((row) => row.reference === REFERENCES.shared);
    expect(shared?.outstandingPrincipalKobo).toBe(AMOUNTS.sharedInvestorA);

    const detail = await request(server)
      .get(`/api/transactions/${shared!.id}`)
      .set("cookie", cookie);
    for (const body of [list.text, detail.text]) {
      expect(body).not.toContain("Investor B");
      expect(body).not.toContain(String(AMOUNTS.sharedInvestorB));
    }
  });

  it("an investor cannot open another investor's transaction and gets 404", async () => {
    const alpha = await idOf(REFERENCES.alpha);
    const cookie = await signIn(server, "investor.b@capital.example");
    const response = await request(server)
      .get(`/api/transactions/${alpha}`)
      .set("cookie", cookie);
    expect(response.status).toBe(404);

    // Exactly the answer for a transaction that does not exist.
    const missing = await request(server)
      .get("/api/transactions/00000000-0000-4000-8000-000000000000")
      .set("cookie", cookie);
    expect(response.body).toEqual(missing.body);
  });

  it("an investee cannot open another investee's transaction and gets 404", async () => {
    const horizon = await idOf(REFERENCES.horizon);
    const cookie = await signIn(server, "alpha@commodities.example");
    const response = await request(server)
      .get(`/api/transactions/${horizon}`)
      .set("cookie", cookie);
    expect(response.status).toBe(404);
    const own = await listAs("alpha@commodities.example");
    expect(own.map((row) => row.reference)).toEqual([REFERENCES.alpha]);
  });

  it("an investor still sees a transaction after its investment is closed", async () => {
    const rows = await listAs("investor.b@capital.example");
    expect(rows.map((row) => row.reference)).toEqual([
      REFERENCES.meridian,
      REFERENCES.shared,
      REFERENCES.closed,
    ]);
    const closed = rows.find((row) => row.reference === REFERENCES.closed);
    expect(closed?.outstandingPrincipalKobo).toBe(0);
  });
});

describe("caching", () => {
  // Vercel may cache a reply from behind its rewrite if the reply allows it.
  it("marks every reply private and not to be stored", async () => {
    const signedIn = await request(server)
      .post("/api/auth/sign-in/email")
      .set("origin", WEB_ORIGIN)
      .set("x-forwarded-for", uniqueAddress())
      .send({ email: "analyst@prudent.example", password: TEST_PASSWORD });
    const cookie = await signIn(server, "analyst@prudent.example");
    const replies = {
      "sign-in": signedIn,
      "signed-in": await request(server)
        .get("/api/transactions")
        .set("cookie", cookie),
      "401": await request(server).get("/api/transactions"),
      "404": await request(server)
        .get("/api/transactions/00000000-0000-4000-8000-000000000000")
        .set("cookie", cookie),
    };
    expect(
      Object.fromEntries(
        Object.entries(replies).map(([name, reply]) => [
          name,
          [reply.status, reply.headers["cache-control"]],
        ]),
      ),
    ).toEqual({
      "sign-in": [200, "private, no-store"],
      "signed-in": [200, "private, no-store"],
      "401": [401, "private, no-store"],
      "404": [404, "private, no-store"],
    });
  });
});

describe("errors", () => {
  it("refuses a body over the limit with 413 and the usual shape", async () => {
    const cookie = await signIn(server, "analyst@prudent.example");
    const response = await request(server)
      .post("/api/transactions")
      .set("origin", WEB_ORIGIN)
      .set("cookie", cookie)
      .set("content-type", "application/json")
      .send(JSON.stringify({ padding: "x".repeat(200_000) }));
    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      statusCode: 413,
      error: "Payload Too Large",
      message: "The request body is too large.",
    });
  });

  it("answers /api/me with the person and organisation", async () => {
    const cookie = await signIn(server, "meridian@minerals.example");
    const response = await request(server).get("/api/me").set("cookie", cookie);
    expect(response.body).toEqual({
      name: "Grace Audu",
      email: "meridian@minerals.example",
      role: "investee",
      organisationName: "Meridian Minerals",
    });
  });
});
