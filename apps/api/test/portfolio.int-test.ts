import type { NestExpressApplication } from "@nestjs/platform-express";
import {
  auditEvents,
  commodities,
  createDatabase,
  organisations,
  transactions,
} from "@prudent/db";
import { testDatabaseUrl } from "@prudent/db/testing";
import { and, eq } from "drizzle-orm";
import request from "supertest";
import type { App } from "supertest/types";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RiskSchedule } from "../dist/risks/risk-schedule.js";
import { signIn, startTestApp, WEB_ORIGIN } from "./test-app";

let app: NestExpressApplication;
let server: App;
const database = createDatabase(testDatabaseUrl());
const cookies: Record<string, string> = {};
const ids: Record<string, string> = {};
const MILLION = 1_000_000 * 100;

const PEOPLE = {
  analyst: "analyst@prudent.example",
  verifier: "verifier@prudent.example",
  investorA: "investor.a@capital.example",
  investorB: "investor.b@capital.example",
  alpha: "alpha@commodities.example",
} as const;
type Person = keyof typeof PEOPLE;

beforeAll(async () => {
  app = await startTestApp();
  server = app.getHttpServer();
  for (const [name, email] of Object.entries(PEOPLE)) {
    cookies[name] = await signIn(server, email);
  }
  for (const name of ["Investor A", "Investor B", "Alpha Commodities"]) {
    const [row] = await database.db
      .select({ id: organisations.id })
      .from(organisations)
      .where(eq(organisations.name, name));
    if (!row) throw new Error(`${name} missing`);
    ids[name] = row.id;
  }
  const [sesame] = await database.db
    .select({ id: commodities.id })
    .from(commodities)
    .where(eq(commodities.slug, "sesame"));
  if (!sesame) throw new Error("Sesame missing");
  ids.sesame = sesame.id;
});

afterAll(async () => {
  await app.close();
  await database.pool.end();
});

function call(
  who: Person,
  method: "get" | "post" | "patch",
  path: string,
  body?: object,
) {
  const pending = request(server)
    [method](`/api${path}`)
    .set("origin", WEB_ORIGIN)
    .set("cookie", cookies[who] ?? "");
  return body ? pending.send(body) : pending;
}

interface Investment {
  id: string;
  investor: { name: string };
  outstandingPrincipalKobo: number;
  closed: boolean;
  repayments: {
    id: string;
    reference: string;
    amountKobo: number;
    reversedBy: string | null;
  }[];
}
interface Detail {
  id: string;
  investments: Investment[];
  milestones: { id: string; title: string; state: string }[];
}

async function newTransaction(
  options: { investors?: string[]; firstDueOn?: string } = {},
): Promise<Detail> {
  const investors = options.investors ?? ["Investor A"];
  const response = await call("analyst", "post", "/transactions", {
    investeeId: ids["Alpha Commodities"],
    commodityId: ids.sesame,
    title: `Alpha sesame ${Math.random().toString(36).slice(2, 8)}`,
    activity: "Buy sesame around Kano, store it and sell to exporters.",
    location: "Kano",
    plannedVolumeKg: 100_000,
    procurementPriceKoboPerTonne: null,
    projectedSalePriceKoboPerTonne: null,
    shortfallThresholdBps: 1_000,
    startsOn: "2026-10-01",
    endsOn: "2027-12-31",
    investments: investors.map((name, index) => ({
      investorId: ids[name],
      principalKobo: (index === 0 ? 100 : 30) * MILLION,
      principalDueOn: "2027-12-31",
      contractStartsOn: "2026-10-01",
      contractEndsOn: "2027-12-31",
    })),
    milestones: [
      {
        title: "50 tonnes in store",
        dueOn: options.firstDueOn ?? "2027-06-30",
      },
      { title: "All sesame sold", dueOn: "2027-11-30" },
    ],
  });
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return response.body;
}

function investmentOf(detail: Detail, investor = "Investor A"): Investment {
  const found = detail.investments.find((i) => i.investor.name === investor);
  if (!found) throw new Error(`${investor} not in transaction`);
  return found;
}

function repay(
  investmentId: string,
  millions: number,
  reference = "NIP transfer 0001",
) {
  return call("analyst", "post", `/investments/${investmentId}/repayments`, {
    amountKobo: millions * MILLION,
    receivedOn: "2026-12-20",
    reference,
  });
}

describe("repayments", () => {
  it("refuses a repayment larger than the outstanding principal", async () => {
    const detail = await newTransaction();
    const response = await repay(investmentOf(detail).id, 101);
    expect(response.status).toBe(400);
    expect(response.body.fields).toEqual([
      {
        path: "amountKobo",
        message:
          "This is more than the principal still outstanding on this investment.",
      },
    ]);
  });

  it("refuses the second of two repayments recorded at once that together exceed it", async () => {
    const investment = investmentOf(await newTransaction());
    const [first, second] = await Promise.all([
      repay(investment.id, 60, "NIP transfer A"),
      repay(investment.id, 60, "NIP transfer B"),
    ]);
    expect([first.status, second.status].sort()).toEqual([201, 400]);
  });

  it("restores the outstanding principal on a reversal, which cannot be repeated", async () => {
    const detail = await newTransaction();
    const paid: Detail = (await repay(investmentOf(detail).id, 20)).body;
    expect(investmentOf(paid).outstandingPrincipalKobo).toBe(80 * MILLION);
    const repaymentId = investmentOf(paid).repayments[0]?.id;

    const reversed = await call(
      "analyst",
      "post",
      `/repayments/${repaymentId}/reversal`,
      {
        reason: "Recorded against the wrong investment",
      },
    );
    expect(reversed.status).toBe(201);
    const after = investmentOf(reversed.body);
    expect(after.outstandingPrincipalKobo).toBe(100 * MILLION);
    expect(after.repayments).toHaveLength(2);
    expect(after.repayments[0]?.reversedBy).toBe(after.repayments[1]?.id);

    const again = await call(
      "analyst",
      "post",
      `/repayments/${repaymentId}/reversal`,
      {
        reason: "Twice",
      },
    );
    expect(again.status).toBe(409);
    expect(again.body.message).toBe(
      "This repayment has already been reversed.",
    );
  });

  it("refuses to close an investment while principal is outstanding", async () => {
    const investment = investmentOf(await newTransaction());
    const early = await call(
      "analyst",
      "post",
      `/investments/${investment.id}/close`,
    );
    expect(early.status).toBe(409);
    expect(early.body.message).toBe(
      "Principal is still outstanding, so this investment cannot be closed.",
    );
    await repay(investment.id, 100);
    const closed = await call(
      "analyst",
      "post",
      `/investments/${investment.id}/close`,
    );
    expect(closed.status).toBe(201);
    expect(investmentOf(closed.body).closed).toBe(true);
  });

  it("never shows an investor another investor's repayment", async () => {
    const detail = await newTransaction({
      investors: ["Investor A", "Investor B"],
    });
    await repay(
      investmentOf(detail, "Investor B").id,
      7,
      "NIP transfer FOR-B-ONLY",
    );
    const asA = await call("investorA", "get", `/transactions/${detail.id}`);
    expect(asA.status).toBe(200);
    expect(asA.text).not.toContain("FOR-B-ONLY");
    expect(asA.text).not.toContain(String(7 * MILLION));
    const asInvestee = await call("alpha", "get", `/transactions/${detail.id}`);
    expect(asInvestee.text).toContain("FOR-B-ONLY");
  });

  it("does not move the transaction's updatedAt, so a verified report still publishes", async () => {
    const detail = await newTransaction();
    const report = await call(
      "analyst",
      "post",
      `/transactions/${detail.id}/reports`,
      {
        title: "December visit",
        visitedOn: "2026-12-20",
        findings: "Counted stock.",
        procuredVolumeKg: 95_000,
        soldVolumeKg: 0,
        milestones: [],
      },
    );
    const reportId = report.body.id;
    await call("analyst", "post", `/reports/${reportId}/submit`);
    await call("verifier", "post", `/reports/${reportId}/verify`);
    const before = await database.db
      .select({ updatedAt: transactions.updatedAt })
      .from(transactions)
      .where(eq(transactions.id, detail.id));

    const investment = investmentOf(detail);
    const paid: Detail = (await repay(investment.id, 100)).body;
    const repaymentId = investmentOf(paid).repayments[0]?.id;
    await call("analyst", "post", `/repayments/${repaymentId}/reversal`, {
      reason: "Bounced",
    });
    await repay(investment.id, 100, "NIP transfer again");
    await call("analyst", "post", `/investments/${investment.id}/close`);

    const after = await database.db
      .select({ updatedAt: transactions.updatedAt })
      .from(transactions)
      .where(eq(transactions.id, detail.id));
    expect(after).toEqual(before);
    const published = await call(
      "verifier",
      "post",
      `/reports/${reportId}/publish`,
    );
    expect(published.status).toBe(201);
  });
});

describe("what an investee may do", () => {
  it("refuses an investee who records or changes anything", async () => {
    const detail = await newTransaction();
    const investment = investmentOf(
      (await repay(investmentOf(detail).id, 10)).body,
    );
    const repaymentId = investment.repayments[0]?.id;
    const attempts = [
      call("alpha", "post", `/investments/${investment.id}/repayments`, {
        amountKobo: MILLION,
        receivedOn: "2026-12-20",
        reference: "Self-reported",
      }),
      call("alpha", "post", `/repayments/${repaymentId}/reversal`, {
        reason: "No",
      }),
      call("alpha", "post", `/investments/${investment.id}/close`),
      call("alpha", "patch", `/transactions/${detail.id}`, {
        title: "Renamed",
      }),
      call("alpha", "post", `/transactions/${detail.id}/reports`, {}),
      call(
        "alpha",
        "post",
        "/alerts/00000000-0000-4000-8000-000000000000/recommendations",
        {
          action: "Do nothing",
          responsibleParty: "prudent",
          dueOn: "2027-01-10",
        },
      ),
      call(
        "alpha",
        "post",
        "/recommendations/00000000-0000-4000-8000-000000000000/complete",
      ),
      call("alpha", "get", "/activity"),
    ];
    for (const response of await Promise.all(attempts)) {
      expect(response.status).toBe(403);
    }
  });
});

describe("the activity trail", () => {
  it("pages without repeating an event, and counts every match", async () => {
    const first = await call("analyst", "get", "/activity?limit=3");
    const second = await call("analyst", "get", "/activity?limit=3&offset=3");
    expect(first.status).toBe(200);
    expect(first.body.entries).toHaveLength(3);
    expect(second.body.total).toBe(first.body.total);
    const ids = [...first.body.entries, ...second.body.entries].map(
      (entry: { id: string }) => entry.id,
    );
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("risks over time", () => {
  it("opens an alert for an overdue milestone, and a published completion resolves it", async () => {
    const detail = await newTransaction({ firstDueOn: "2026-12-01" });
    const overdue = detail.milestones[0];
    if (!overdue) throw new Error("No milestone");

    const run = await app.get(RiskSchedule).runOnce();
    expect(run?.failed).toBe(0);
    const opened = await call(
      "investorA",
      "get",
      `/transactions/${detail.id}/alerts`,
    );
    expect(opened.body).toEqual([
      expect.objectContaining({
        status: "open",
        severity: "warning",
        figures: {
          kind: "milestone_overdue",
          milestoneId: overdue.id,
          title: "50 tonnes in store",
          dueOn: "2026-12-01",
        },
      }),
    ]);

    const report = await call(
      "analyst",
      "post",
      `/transactions/${detail.id}/reports`,
      {
        title: "December visit",
        visitedOn: "2026-12-20",
        findings: "50 tonnes found in store.",
        procuredVolumeKg: 95_000,
        soldVolumeKg: 0,
        milestones: [{ milestoneId: overdue.id, completedOn: "2026-12-05" }],
      },
    );
    const reportId = report.body.id;
    await call("analyst", "post", `/reports/${reportId}/submit`);
    await call("verifier", "post", `/reports/${reportId}/verify`);
    await call("verifier", "post", `/reports/${reportId}/publish`);
    const resolved = await call(
      "investorA",
      "get",
      `/transactions/${detail.id}/alerts`,
    );
    expect(
      resolved.body.map((alert: { status: string }) => alert.status),
    ).toEqual(["resolved"]);
  });

  it("lets Prudent add and complete a recommendation the investee can read", async () => {
    const detail = await newTransaction({ firstDueOn: "2026-12-02" });
    await app.get(RiskSchedule).runOnce();
    const [alert] = (
      await call("analyst", "get", `/transactions/${detail.id}/alerts`)
    ).body;
    const past = await call(
      "analyst",
      "post",
      `/alerts/${alert.id}/recommendations`,
      {
        action: "Confirm the new date for the first 50 tonnes",
        responsibleParty: "investee",
        dueOn: "2026-01-01",
      },
    );
    expect(past.status).toBe(400);
    const added = await call(
      "analyst",
      "post",
      `/alerts/${alert.id}/recommendations`,
      {
        action: "Confirm the new date for the first 50 tonnes",
        responsibleParty: "investee",
        dueOn: "2027-01-15",
      },
    );
    expect(added.status).toBe(201);
    const recommendation = added.body.recommendations[0];
    expect(recommendation).toMatchObject({
      state: "open",
      responsibleParty: "investee",
    });

    const home = await call("alpha", "get", "/portfolio");
    expect(
      home.body.actions.some(
        (action: { id: string }) => action.id === recommendation.id,
      ),
    ).toBe(true);
    const completed = await call(
      "analyst",
      "post",
      `/recommendations/${recommendation.id}/complete`,
    );
    expect(completed.body.recommendations[0].state).toBe("completed");
    const again = await call(
      "analyst",
      "post",
      `/recommendations/${recommendation.id}/complete`,
    );
    expect(again.status).toBe(409);
  });
});

describe("finishing a transaction", () => {
  const COMPLETED =
    "This transaction is completed: every investment is closed, so it takes no new reports, repayments, recommendations or changes to its terms.";

  async function publishShortfall(transactionId: string) {
    const written = await call(
      "analyst",
      "post",
      `/transactions/${transactionId}/reports`,
      {
        title: "December visit",
        visitedOn: "2026-12-20",
        findings: "80 tonnes in the Kano warehouse.",
        procuredVolumeKg: 80_000,
        soldVolumeKg: 0,
        milestones: [],
      },
    );
    expect(written.status).toBe(201);
    const reportId: string = written.body.id;
    for (const [who, action] of [
      ["analyst", "submit"],
      ["verifier", "verify"],
      ["verifier", "publish"],
    ] as const) {
      const moved = await call(who, "post", `/reports/${reportId}/${action}`);
      expect(moved.status, JSON.stringify(moved.body)).toBe(201);
    }
  }

  async function status(transactionId: string) {
    const [row] = await database.db
      .select({
        status: transactions.status,
        completedAt: transactions.completedAt,
      })
      .from(transactions)
      .where(eq(transactions.id, transactionId));
    return row;
  }

  function close(investmentId: string) {
    return call("analyst", "post", `/investments/${investmentId}/close`);
  }

  it("closing the last of two investments completes the transaction, the first does not", async () => {
    const detail = await newTransaction({
      investors: ["Investor A", "Investor B"],
    });
    await publishShortfall(detail.id);
    const a = investmentOf(detail, "Investor A");
    const b = investmentOf(detail, "Investor B");

    await repay(a.id, 100);
    expect((await close(a.id)).status).toBe(201);
    expect(await status(detail.id)).toEqual({
      status: "active",
      completedAt: null,
    });

    await repay(b.id, 30);
    const last = await close(b.id);
    expect(last.status).toBe(201);
    expect(last.body.status).toBe("completed");
    expect(last.body.completedAt).not.toBeNull();
    expect((await status(detail.id))?.status).toBe("completed");

    const alerts = await call(
      "analyst",
      "get",
      `/transactions/${detail.id}/alerts`,
    );
    expect(alerts.body.length).toBeGreaterThan(0);
    expect(
      alerts.body.every(
        (alert: { status: string }) => alert.status === "resolved",
      ),
    ).toBe(true);
    const audited = await database.db
      .select({ actorId: auditEvents.actorId })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.action, "transaction.completed"),
          eq(auditEvents.entityId, detail.id),
        ),
      );
    expect(audited).toHaveLength(1);

    const listed = await call("investorA", "get", "/transactions");
    expect(
      listed.body.find((row: { id: string }) => row.id === detail.id),
    ).toMatchObject({ status: "completed" });
  });

  it("refuses a new report on a completed transaction", async () => {
    const detail = await newTransaction();
    const investment = investmentOf(detail);
    await repay(investment.id, 100);
    await close(investment.id);

    const report = await call(
      "analyst",
      "post",
      `/transactions/${detail.id}/reports`,
      {
        title: "Late visit",
        visitedOn: "2026-12-20",
        findings: "Nothing left in store.",
        procuredVolumeKg: 100_000,
        soldVolumeKg: 100_000,
        milestones: [],
      },
    );
    expect(report.status).toBe(409);
    expect(report.body.message).toBe(COMPLETED);
    const terms = await call("analyst", "patch", `/transactions/${detail.id}`, {
      location: "Zaria",
    });
    expect(terms.status).toBe(409);
    expect(terms.body.message).toBe(COMPLETED);
    const repayment = await repay(investment.id, 1);
    expect(repayment.status).toBe(409);
    expect(repayment.body.message).toBe(COMPLETED);
  });

  it("refuses to close the last investment while a report is unfinished", async () => {
    const detail = await newTransaction();
    const investment = investmentOf(detail);
    await repay(investment.id, 100);
    await call("analyst", "post", `/transactions/${detail.id}/reports`, {
      title: "Final count",
      visitedOn: "2026-12-20",
      findings: "Counting the last bags.",
      procuredVolumeKg: 100_000,
      soldVolumeKg: 100_000,
      milestones: [],
    });
    const refused = await close(investment.id);
    expect(refused.status).toBe(409);
    expect(refused.body.message).toBe(
      'This is the last open investment, and closing it completes the transaction. Publish "Final count" first.',
    );
    expect((await status(detail.id))?.status).toBe("active");
  });
});

describe("charts and figures", () => {
  interface Row {
    id: string;
    principalKobo: number;
    outstandingPrincipalKobo: number;
    dues: { outstandingKobo: number; repaidKobo: number }[];
    stock: { known: boolean; reason?: string };
  }
  interface Portfolio {
    transactions: Row[];
    byCommodity: { commodity: string; outstandingKobo: number }[];
    upcoming: { kind: string; title: string; transaction: { id: string } }[];
  }

  it("an investor's charts and exposure contain only its own money", async () => {
    const detail = await newTransaction({
      investors: ["Investor A", "Investor B"],
    });
    const response = await call("investorB", "get", "/portfolio");
    expect(response.status).toBe(200);
    const portfolio = response.body as Portfolio;
    const row = portfolio.transactions.find((r) => r.id === detail.id);
    // Investor B put in NGN 30m of the NGN 130m.
    expect(row).toMatchObject({
      principalKobo: 30 * MILLION,
      outstandingPrincipalKobo: 30 * MILLION,
      dues: [{ outstandingKobo: 30 * MILLION, repaidKobo: 0 }],
    });
    const own = portfolio.transactions.reduce(
      (sum, r) => sum + r.outstandingPrincipalKobo,
      0,
    );
    expect(
      portfolio.byCommodity.reduce((sum, c) => sum + c.outstandingKobo, 0),
    ).toBe(own);
    const principalDates = portfolio.upcoming.filter(
      (date) => date.kind === "principal" && date.transaction.id === detail.id,
    );
    expect(principalDates.map((date) => date.title)).toEqual(["Investor B"]);
    const asInvestor = await call(
      "investorB",
      "get",
      `/transactions/${detail.id}`,
    );
    expect(asInvestor.body.market.breakEven).toBeNull();
  });

  it("a deal with no price, no report or everything sold shows a reason, not zero", async () => {
    const detail = await newTransaction();
    const before = await call("analyst", "get", `/transactions/${detail.id}`);
    expect(before.body.market.earnings).toEqual({
      plan: { known: false, reason: "no_procurement_price" },
      today: { known: false, reason: "no_procurement_price" },
    });
    expect(
      before.body.market.coverUnderFalls.map(
        (fall: { cover: unknown }) => fall.cover,
      ),
    ).toEqual(
      [0, 1, 2].map(() => ({ known: false, reason: "no_published_report" })),
    );
    expect(before.body.visits).toEqual([]);

    const report = await call(
      "analyst",
      "post",
      `/transactions/${detail.id}/reports`,
      {
        title: "Everything sold",
        visitedOn: "2026-12-20",
        findings: "All 50 tonnes bought have been sold.",
        procuredVolumeKg: 50_000,
        soldVolumeKg: 50_000,
        milestones: [],
      },
    );
    const reportId = report.body.id;
    for (const [who, action] of [
      ["analyst", "submit"],
      ["verifier", "verify"],
      ["verifier", "publish"],
    ] as const) {
      const moved = await call(who, "post", `/reports/${reportId}/${action}`);
      expect(moved.status, JSON.stringify(moved.body)).toBe(201);
    }
    const after = await call("analyst", "get", `/transactions/${detail.id}`);
    expect(
      after.body.market.coverUnderFalls.map(
        (fall: { cover: unknown }) => fall.cover,
      ),
    ).toEqual([0, 1, 2].map(() => ({ known: false, reason: "all_sold" })));
    expect(after.body.visits).toEqual([
      {
        reportId,
        visitedOn: "2026-12-20",
        procuredVolumeKg: 50_000,
        soldVolumeKg: 50_000,
      },
    ]);
    const portfolio = (await call("analyst", "get", "/portfolio"))
      .body as Portfolio;
    expect(
      portfolio.transactions.find((row) => row.id === detail.id)?.stock,
    ).toEqual({ known: false, reason: "all_sold" });
  });

  it("counts the open alerts each person may see", async () => {
    const analyst = await call("analyst", "get", "/alerts/open-count");
    const all = await call("analyst", "get", "/alerts");
    expect(analyst.body).toEqual({
      open: (all.body as { status: string }[]).filter(
        (alert) => alert.status === "open",
      ).length,
    });
    const investor = await call("investorB", "get", "/alerts/open-count");
    const visible = await call("investorB", "get", "/alerts");
    expect(investor.body.open).toBe(
      (visible.body as { status: string }[]).filter(
        (alert) => alert.status === "open",
      ).length,
    );
  });
});
