import type { NestExpressApplication } from "@nestjs/platform-express";
import {
  auditEvents,
  commodities,
  createDatabase,
  monitoringReports,
  organisations,
  reportVersions,
  transactions,
  user,
} from "@prudent/db";
import { testDatabaseUrl } from "@prudent/db/testing";
import { and, eq } from "drizzle-orm";
import request from "supertest";
import type { App } from "supertest/types";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { signIn, startTestApp, WEB_ORIGIN } from "./test-app";

let app: NestExpressApplication;
let server: App;
const database = createDatabase(testDatabaseUrl());
const cookies: Record<string, string> = {};
const ids: Record<string, string> = {};

async function idWhere<T extends { id: string }>(rows: Promise<T[]>) {
  const [row] = await rows;
  if (!row) throw new Error("Seed row missing");
  return row.id;
}

beforeAll(async () => {
  app = await startTestApp();
  server = app.getHttpServer();
  for (const [name, email] of Object.entries({
    analyst: "analyst@prudent.example",
    verifier: "verifier@prudent.example",
    investorA: "investor.a@capital.example",
    investorB: "investor.b@capital.example",
    alpha: "alpha@commodities.example",
  })) {
    cookies[name] = await signIn(server, email);
  }
  const organisation = (name: string) =>
    idWhere(
      database.db
        .select({ id: organisations.id })
        .from(organisations)
        .where(eq(organisations.name, name)),
    );
  ids.investorA = await organisation("Investor A");
  ids.investorB = await organisation("Investor B");
  ids.alpha = await organisation("Alpha Commodities");
  ids.sesame = await idWhere(
    database.db
      .select({ id: commodities.id })
      .from(commodities)
      .where(eq(commodities.slug, "sesame")),
  );
});

afterAll(async () => {
  await app.close();
  await database.pool.end();
});

function alphaSesame(title: string) {
  return {
    investeeId: ids.alpha,
    commodityId: ids.sesame,
    title,
    activity: "Buy sesame from Kano farmers, clean it and sell to exporters.",
    location: "Kano",
    plannedVolumeKg: 500_000,
    procurementPriceKoboPerTonne: 140_000_050,
    projectedSalePriceKoboPerTonne: 180_000_000,
    shortfallThresholdBps: 1_000,
    startsOn: "2027-01-01",
    endsOn: "2027-12-31",
    investments: [
      {
        investorId: ids.investorA,
        principalKobo: 100_000_000_00,
        principalDueOn: "2027-12-31",
        contractStartsOn: "2027-01-01",
        contractEndsOn: "2027-12-31",
      },
    ],
    milestones: [
      { title: "First 100 tonnes in store", dueOn: "2027-03-31" },
      { title: "All sesame sold", dueOn: "2027-11-30" },
    ],
  };
}

function post(cookie: string, body: object) {
  return request(server)
    .post("/api/transactions")
    .set("origin", WEB_ORIGIN)
    .set("cookie", cookie)
    .send(body);
}

function patch(cookie: string, id: string, body: object) {
  return request(server)
    .patch(`/api/transactions/${id}`)
    .set("origin", WEB_ORIGIN)
    .set("cookie", cookie)
    .send(body);
}

async function titled(title: string) {
  return database.db
    .select({ id: transactions.id })
    .from(transactions)
    .where(eq(transactions.title, title));
}

describe("creating a transaction", () => {
  it("creates a transaction with its investments, milestones and audit event", async () => {
    const response = await post(
      cookies.analyst!,
      alphaSesame("Alpha sesame 2027"),
    );
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      reference: expect.stringMatching(/^PRU-\d{4,}$/),
      title: "Alpha sesame 2027",
      investee: { id: ids.alpha, name: "Alpha Commodities" },
      commodity: { slug: "sesame" },
      plannedVolumeKg: 500_000,
      procurementPriceKoboPerTonne: 140_000_050,
      outstandingPrincipalKobo: 100_000_000_00,
      termsLocked: false,
      investments: [
        {
          investor: { name: "Investor A" },
          principalKobo: 100_000_000_00,
          repaidKobo: 0,
          outstandingPrincipalKobo: 100_000_000_00,
          closed: false,
        },
      ],
      milestones: [
        { title: "First 100 tonnes in store", position: 1, state: "upcoming" },
        { title: "All sesame sold", position: 2, state: "upcoming" },
      ],
    });
    const events = await database.db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.action, "transaction.created"),
          eq(auditEvents.entityId, response.body.id),
        ),
      );
    expect(events).toHaveLength(1);
    expect(events[0]?.details).toMatchObject({
      reference: response.body.reference,
    });
  });

  it("saves nothing when one milestone is invalid", async () => {
    const body = alphaSesame("Never saved");
    body.milestones[1] = { title: "All sesame sold", dueOn: "2027-02-30" };
    const response = await post(cookies.analyst!, body);
    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      statusCode: 400,
      error: "Bad Request",
      message: "Some details need correcting.",
      fields: [{ path: "milestones.1.dueOn", message: "Enter a real date." }],
    });
    expect(await titled("Never saved")).toEqual([]);
  });

  it("names each field typia refuses, in plain words", async () => {
    const body = {
      ...alphaSesame("Bad fields"),
      title: "",
      plannedVolumeKg: 0.5,
      milestones: [],
    };
    const response = await post(cookies.analyst!, body);
    expect(response.status).toBe(400);
    expect(response.body.fields).toEqual(
      expect.arrayContaining([
        { path: "title", message: "This is required." },
        { path: "plannedVolumeKg", message: "Enter a whole number." },
        { path: "milestones", message: "Add at least one." },
      ]),
    );
  });

  it("gives two transactions created at once different references", async () => {
    const [first, second] = await Promise.all([
      post(cookies.analyst!, alphaSesame("At once 1")),
      post(cookies.verifier!, alphaSesame("At once 2")),
    ]);
    expect(first?.status).toBe(201);
    expect(second?.status).toBe(201);
    expect(first?.body.reference).not.toBe(second?.body.reference);
  });

  it("refuses to move a transaction to another investee", async () => {
    const created = await post(
      cookies.analyst!,
      alphaSesame("Stays with Alpha"),
    );
    const response = await patch(cookies.analyst!, created.body.id, {
      investeeId: ids.investorA,
    });
    expect(response.status).toBe(400);
    expect(response.body.fields).toEqual([
      { path: "investeeId", message: "This cannot be set here." },
    ]);
  });

  it("refuses an investee organisation as an investor", async () => {
    const body = alphaSesame("Investee as investor");
    body.investments[0]!.investorId = ids.alpha!;
    const response = await post(cookies.analyst!, body);
    expect(response.status).toBe(400);
    expect(response.body.fields).toEqual([
      {
        path: "investments.0.investorId",
        message: "Choose an investor organisation.",
      },
    ]);
    expect(await titled("Investee as investor")).toEqual([]);
  });

  it("refuses the same investor twice", async () => {
    const body = alphaSesame("Twice");
    body.investments.push({ ...body.investments[0]! });
    const response = await post(cookies.analyst!, body);
    expect(response.body.fields).toEqual([
      {
        path: "investments.1.investorId",
        message: "This investor is already listed.",
      },
    ]);
  });

  it("refuses an investor or investee who tries to create or change one", async () => {
    const created = await post(cookies.analyst!, alphaSesame("Not theirs"));
    for (const who of ["investorA", "alpha"]) {
      expect((await post(cookies[who]!, alphaSesame("Theirs"))).status).toBe(
        403,
      );
      expect(
        (await patch(cookies[who]!, created.body.id, { title: "Changed" }))
          .status,
      ).toBe(403);
    }
    expect(await titled("Theirs")).toEqual([]);
  });
});

describe("who sees what", () => {
  it("shows an investor only its own investment in a shared transaction", async () => {
    const body = alphaSesame("Shared 2027");
    body.investments.push({
      ...body.investments[0]!,
      investorId: ids.investorB!,
      principalKobo: 45_000_000_00,
    });
    const created = await post(cookies.analyst!, body);
    const read = (who: string) =>
      request(server)
        .get(`/api/transactions/${created.body.id}`)
        .set("cookie", cookies[who]!);

    const asB = await read("investorB");
    expect(asB.body.investments).toHaveLength(1);
    expect(asB.body.investments[0].investor.name).toBe("Investor B");
    expect(asB.body.outstandingPrincipalKobo).toBe(45_000_000_00);
    expect(asB.text).not.toContain("Investor A");

    for (const who of ["analyst", "alpha"]) {
      const full = await read(who);
      expect(
        full.body.investments.map(
          (investment: { investor: { name: string } }) =>
            investment.investor.name,
        ),
      ).toEqual(["Investor A", "Investor B"]);
      expect(full.body.outstandingPrincipalKobo).toBe(145_000_000_00);
    }
  });
});

describe("changing terms", () => {
  it("records the old and new values when terms change", async () => {
    const created = await post(cookies.analyst!, alphaSesame("To change"));
    const milestones: { id: string; title: string; dueOn: string }[] =
      created.body.milestones;
    const response = await patch(cookies.verifier!, created.body.id, {
      plannedVolumeKg: 600_000,
      milestones: [
        { title: "Contracts signed", dueOn: "2027-01-31" },
        ...milestones
          .reverse()
          .map(({ id, title, dueOn }) => ({ id, title, dueOn })),
      ],
    });
    expect(response.status).toBe(200);
    expect(response.body.plannedVolumeKg).toBe(600_000);
    expect(
      response.body.milestones.map(
        (milestone: { title: string }) => milestone.title,
      ),
    ).toEqual([
      "Contracts signed",
      "All sesame sold",
      "First 100 tonnes in store",
    ]);

    const [event] = await database.db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.action, "transaction.updated"),
          eq(auditEvents.entityId, created.body.id),
        ),
      );
    expect(event?.details).toMatchObject({
      before: { plannedVolumeKg: 500_000 },
      after: { plannedVolumeKg: 600_000 },
    });
  });

  it("refuses to change terms after a report is published", async () => {
    const created = await post(cookies.analyst!, alphaSesame("Published"));
    const person = (email: string) =>
      idWhere(
        database.db
          .select({ id: user.id })
          .from(user)
          .where(eq(user.email, email)),
      );
    const [report] = await database.db
      .insert(monitoringReports)
      .values({
        transactionId: created.body.id,
        title: "March visit",
        visitedOn: "2027-03-15",
      })
      .returning({ id: monitoringReports.id });
    await database.db.insert(reportVersions).values({
      reportId: report!.id,
      version: 1,
      status: "published",
      findings: "120 tonnes in store.",
      procuredVolumeKg: 120_000,
      soldVolumeKg: 0,
      authorId: await person("analyst@prudent.example"),
      verifierId: await person("verifier@prudent.example"),
      verifiedAt: new Date("2027-03-16T10:00:00Z"),
      publishedAt: new Date("2027-03-16T11:00:00Z"),
    });

    const response = await patch(cookies.analyst!, created.body.id, {
      title: "Too late",
    });
    expect(response.status).toBe(409);
    expect(response.body.message).toBe(
      "A report on this transaction has been published, so its terms can no longer change.",
    );
    const read = await request(server)
      .get(`/api/transactions/${created.body.id}`)
      .set("cookie", cookies.analyst!);
    expect(read.body).toMatchObject({ title: "Published", termsLocked: true });
  });
});

describe("organisations", () => {
  it("lets Prudent create and edit an organisation, but not change its kind", async () => {
    const created = await request(server)
      .post("/api/organisations")
      .set("origin", WEB_ORIGIN)
      .set("cookie", cookies.analyst!)
      .send({
        kind: "investee",
        name: "Delta Grains",
        sector: "Agriculture",
        location: "Kaduna",
        contactName: "Bola Ade",
        contactEmail: "bola@delta.example",
      });
    expect(created.status).toBe(201);
    const edited = await request(server)
      .patch(`/api/organisations/${created.body.id}`)
      .set("origin", WEB_ORIGIN)
      .set("cookie", cookies.analyst!)
      .send({ location: "Zaria" });
    expect(edited.body).toMatchObject({ kind: "investee", location: "Zaria" });

    const kindChange = await request(server)
      .patch(`/api/organisations/${created.body.id}`)
      .set("origin", WEB_ORIGIN)
      .set("cookie", cookies.analyst!)
      .send({ kind: "investor" });
    expect(kindChange.status).toBe(400);
    expect(kindChange.body.fields).toEqual([
      { path: "kind", message: "This cannot be set here." },
    ]);

    const investees = await request(server)
      .get("/api/organisations?kind=investee")
      .set("cookie", cookies.analyst!);
    expect(
      investees.body.map((organisation: { name: string }) => organisation.name),
    ).toContain("Delta Grains");
  });

  it("keeps organisations from investors and investees", async () => {
    const response = await request(server)
      .get("/api/organisations")
      .set("cookie", cookies.investorA!);
    expect(response.status).toBe(403);
  });
});

describe("choosing people", () => {
  function search(kind: string, text: string) {
    return request(server)
      .get(
        `/api/organisations/search?kind=${kind}&text=${encodeURIComponent(text)}`,
      )
      .set("cookie", cookies.analyst!);
  }

  it("finds an investee by part of its name and returns at most 20", async () => {
    for (let index = 1; index <= 22; index += 1) {
      const created = await request(server)
        .post("/api/organisations")
        .set("origin", WEB_ORIGIN)
        .set("cookie", cookies.analyst!)
        .send({
          kind: "investee",
          name: `Zinder Farm ${String(index).padStart(2, "0")}`,
          sector: "Agriculture",
          location: "Kano",
          contactName: "Musa Ali",
          contactEmail: `zinder${index}@farm.example`,
        });
      expect(created.status).toBe(201);
    }
    const many = await search("investee", "inder far");
    expect(many.status).toBe(200);
    expect(many.body.total).toBe(22);
    expect(many.body.matches).toHaveLength(20);
    expect(many.body.matches[0]).toMatchObject({
      name: "Zinder Farm 01",
      sector: "Agriculture",
      location: "Kano",
    });

    const one = await search("investee", "ALPHA");
    expect(
      one.body.matches.map((match: { name: string }) => match.name),
    ).toEqual(["Alpha Commodities"]);
    const investorsOnly = await search("investor", "alpha");
    expect(investorsOnly.body).toEqual({ matches: [], total: 0 });
    const wildcard = await search("investee", "%");
    expect(wildcard.body.total).toBe(0);
  });

  it("is for Prudent only", async () => {
    const response = await request(server)
      .get("/api/organisations/search?kind=investee&text=a")
      .set("cookie", cookies.investorA!);
    expect(response.status).toBe(403);
  });
});

describe("starting from a past deal", () => {
  it("using a past deal copies no amount, price or date", async () => {
    const title = `Past deal ${Math.random().toString(36).slice(2, 8)}`;
    expect((await post(cookies.analyst!, alphaSesame(title))).status).toBe(201);

    const response = await request(server)
      .get(`/api/transactions/past-deals?investeeId=${ids.alpha}`)
      .set("cookie", cookies.analyst!);
    expect(response.status).toBe(200);
    expect(response.body.length).toBeLessThanOrEqual(5);
    const deal = response.body.find(
      (found: { title: string }) => found.title === title,
    );
    expect(deal).toMatchObject({
      commodity: { name: "Sesame" },
      startsOn: "2027-01-01",
      investors: [{ name: "Investor A" }],
    });
    expect(deal.copy).toEqual({
      commodityId: ids.sesame,
      investorIds: [ids.investorA],
      location: "Kano",
      activity: "Buy sesame from Kano farmers, clean it and sell to exporters.",
      shortfallThresholdBps: 1_000,
      milestoneTitles: ["First 100 tonnes in store", "All sesame sold"],
    });
    const copied = JSON.stringify(deal.copy);
    for (const agreedAgain of [
      "10000000000",
      "140000050",
      "180000000",
      "500000",
      "2027-",
    ]) {
      expect(copied).not.toContain(agreedAgain);
    }
  });

  it("lists newest first, investors in the order added and milestones in order", async () => {
    const investee = await request(server)
      .post("/api/organisations")
      .set("origin", WEB_ORIGIN)
      .set("cookie", cookies.analyst!)
      .send({
        kind: "investee",
        name: "Ordering Traders",
        sector: "Agriculture",
        location: "Kano",
        contactName: "Ada Obi",
        contactEmail: "ada@ordering.example",
      });
    expect(investee.status).toBe(201);
    const deal = (title: string, startsOn: string, investorId: string) => ({
      ...alphaSesame(title),
      investeeId: investee.body.id,
      startsOn,
      investments: [{ ...alphaSesame(title).investments[0]!, investorId }],
      milestones: [
        { title: "Lease the store", dueOn: "2027-02-28" },
        { title: "First 100 tonnes in store", dueOn: "2027-03-31" },
        { title: "All sesame sold", dueOn: "2027-11-30" },
      ],
    });
    const older = await post(
      cookies.analyst!,
      deal("Older deal", "2027-01-01", ids.investorA!),
    );
    const newer = await post(
      cookies.analyst!,
      deal("Newer deal", "2027-02-01", ids.investorB!),
    );
    expect([older.status, newer.status]).toEqual([201, 201]);
    // Investor A joins the newer deal after Investor B, so it comes second
    // although its name sorts first.
    const joined = await patch(cookies.analyst!, newer.body.id, {
      investments: [
        ...deal("Newer deal", "2027-02-01", ids.investorB!).investments,
        { ...alphaSesame("x").investments[0]!, investorId: ids.investorA! },
      ],
    });
    expect(joined.status).toBe(200);

    const response = await request(server)
      .get(`/api/transactions/past-deals?investeeId=${investee.body.id}`)
      .set("cookie", cookies.analyst!);
    expect(response.status).toBe(200);
    const copy = {
      location: "Kano",
      activity: "Buy sesame from Kano farmers, clean it and sell to exporters.",
      shortfallThresholdBps: 1_000,
      milestoneTitles: [
        "Lease the store",
        "First 100 tonnes in store",
        "All sesame sold",
      ],
    };
    expect(response.body).toEqual([
      {
        id: newer.body.id,
        reference: newer.body.reference,
        title: "Newer deal",
        commodity: { id: ids.sesame, name: "Sesame" },
        startsOn: "2027-02-01",
        status: "active",
        investors: [
          { id: ids.investorB, name: "Investor B" },
          { id: ids.investorA, name: "Investor A" },
        ],
        copy: {
          ...copy,
          commodityId: ids.sesame,
          investorIds: [ids.investorB, ids.investorA],
        },
      },
      {
        id: older.body.id,
        reference: older.body.reference,
        title: "Older deal",
        commodity: { id: ids.sesame, name: "Sesame" },
        startsOn: "2027-01-01",
        status: "active",
        investors: [{ id: ids.investorA, name: "Investor A" }],
        copy: {
          ...copy,
          commodityId: ids.sesame,
          investorIds: [ids.investorA],
        },
      },
    ]);
  });

  it("returns nothing for an investee with no deals", async () => {
    const created = await request(server)
      .post("/api/organisations")
      .set("origin", WEB_ORIGIN)
      .set("cookie", cookies.analyst!)
      .send({
        kind: "investee",
        name: "Brand New Traders",
        sector: "Agriculture",
        location: "Jos",
        contactName: "Ada Obi",
        contactEmail: "ada@new.example",
      });
    const response = await request(server)
      .get(`/api/transactions/past-deals?investeeId=${created.body.id}`)
      .set("cookie", cookies.analyst!);
    expect(response.body).toEqual([]);
  });
});
