import type { INestApplicationContext } from "@nestjs/common";
import { commodities, organisations, transactions, user } from "@prudent/db";
import { lagosToday } from "@prudent/domain";
import { eq } from "drizzle-orm";
import type { PrudentScope } from "../access/access.decorators";
import { DatabaseConnection } from "../database.connection";
import { MarketRepository } from "../market/market.repository";
import { RepaymentsService } from "../repayments/repayments.service";
import { EvidenceService } from "../reports/evidence.service";
import { ReportsService } from "../reports/reports.service";
import { RisksService } from "../risks/risks.service";
import { TransactionsService } from "../transactions/transactions.service";

const MILLION_NAIRA = 1_000_000 * 100;

/** Calendar date `days` from today in Lagos, so the demo never looks old. */
function daysFrom(today: string, days: number): string {
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** A tiny PDF that says, inside the file, that it is fictional. */
function fictionalPdf(title: string): File {
  const text = `%PDF-1.4\n% ${title}\n% Fictional evidence for the Prudent Monitoring demo. Not a real document.\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n`;
  return new File([text], `${title.toLowerCase().replaceAll(" ", "-")}.pdf`, {
    type: "application/pdf",
  });
}

/**
 * Builds the three demo transactions through the real services, each step
 * taken by the person who would take it, so every rule, figure, alert and
 * audit event is produced exactly as in use.
 */
export async function seedDemo(app: INestApplicationContext): Promise<void> {
  const { db } = app.get(DatabaseConnection);
  const existing = await db
    .select({ id: transactions.id })
    .from(transactions)
    .limit(1);
  if (existing.length > 0) {
    throw new Error(
      "The database already has transactions. Run pnpm demo:reset to start from an empty one.",
    );
  }

  const person = async (
    email: string,
    role: PrudentScope["role"],
  ): Promise<PrudentScope> => {
    const [row] = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, email));
    if (!row)
      throw new Error(`${email} is not seeded. Run pnpm db:seed first.`);
    return { party: "prudent", userId: row.id, role };
  };
  const idOf = async (rows: Promise<{ id: string }[]>, what: string) => {
    const [row] = await rows;
    if (!row) throw new Error(`${what} is not seeded. Run pnpm db:seed first.`);
    return row.id;
  };
  const organisation = (name: string) =>
    idOf(
      db
        .select({ id: organisations.id })
        .from(organisations)
        .where(eq(organisations.name, name)),
      name,
    );
  const commodity = (slug: string) =>
    idOf(
      db
        .select({ id: commodities.id })
        .from(commodities)
        .where(eq(commodities.slug, slug)),
      slug,
    );

  const analyst = await person("analyst@prudent.example", "prudent_analyst");
  const verifier = await person("verifier@prudent.example", "prudent_verifier");
  const secondVerifier = await person(
    "second.verifier@prudent.example",
    "prudent_verifier",
  );
  const transactionsService = app.get(TransactionsService);
  const reports = app.get(ReportsService);
  const evidence = app.get(EvidenceService);
  const repayments = app.get(RepaymentsService);
  const risks = app.get(RisksService);
  const today = lagosToday(new Date());
  const day = (days: number) => daysFrom(today, days);

  // No outside source prices sesame or lithium, so the demo carries made-up
  // prices, labelled simulated wherever they appear. Soybeans wait for the
  // live IMF price, fetched when the API starts.
  const market = app.get(MarketRepository);
  for (const [slug, naira] of [
    ["sesame", 1_400_000],
    ["lithium", 1_200_000],
  ] as const) {
    await market.addPrice(db, {
      commodityId: await commodity(slug),
      observedOn: today,
      amountMinor: naira * 100,
      currency: "NGN",
      origin: "simulated",
      sourceName: "Prudent demo data",
      sourceUrl: null,
      fetchedAt: new Date(),
    });
  }

  const create = async (terms: {
    investee: string;
    investor: string;
    commodity: string;
    title: string;
    activity: string;
    location: string;
    principalMillions: number;
    plannedTonnes: number;
    procurementNaira: number;
    projectedSaleNaira: number;
    milestones: { title: string; dueOn: string }[];
  }) =>
    transactionsService.create(analyst, {
      investeeId: await organisation(terms.investee),
      commodityId: await commodity(terms.commodity),
      title: terms.title,
      activity: terms.activity,
      location: terms.location,
      plannedVolumeKg: terms.plannedTonnes * 1000,
      procurementPriceKoboPerTonne: terms.procurementNaira * 100,
      projectedSalePriceKoboPerTonne: terms.projectedSaleNaira * 100,
      shortfallThresholdBps: 1_000,
      startsOn: day(-60),
      endsOn: day(240),
      investments: [
        {
          investorId: await organisation(terms.investor),
          principalKobo: terms.principalMillions * MILLION_NAIRA,
          principalDueOn: day(180),
          contractStartsOn: day(-60),
          contractEndsOn: day(240),
        },
      ],
      milestones: terms.milestones,
    });

  // Written by the analyst and published by a verifier, as every visit is.
  const publishedVisit = async (
    transactionId: string,
    visit: Parameters<typeof reports.create>[2],
  ) => {
    const report = await reports.create(analyst, transactionId, visit);
    await reports.submit(analyst, report.id);
    await reports.verify(verifier, report.id);
    await reports.publish(verifier, report.id);
  };

  // Alpha: 80 of 100 tonnes, so the shortfall rule raises the alert itself.
  const alpha = await create({
    investee: "Alpha Commodities",
    investor: "Investor A",
    commodity: "sesame",
    title: "Alpha sesame, harvest season",
    activity:
      "Buy sesame from smallholder farmers around Kano, clean and bag it in the company warehouse, and sell to exporters in Lagos.",
    location: "Kano",
    principalMillions: 100,
    plannedTonnes: 100,
    procurementNaira: 1_150_000,
    projectedSaleNaira: 1_500_000,
    milestones: [
      { title: "First 50 tonnes in store", dueOn: day(-20) },
      { title: "All sesame sold to exporters", dueOn: day(150) },
    ],
  });
  // An earlier visit, so the charts over time have two points.
  await publishedVisit(alpha.id, {
    title: "First Kano buying visit",
    visitedOn: day(-34),
    findings:
      "45 tonnes bought from six buying points and stored in the company warehouse. Bagging under way.",
    procuredVolumeKg: 45_000,
    soldVolumeKg: 0,
    milestones: [],
  });
  const firstMilestone = alpha.milestones[0];
  if (!firstMilestone) throw new Error("Alpha has no milestones");
  const alphaReport = await reports.create(analyst, alpha.id, {
    title: "Kano warehouse visit",
    visitedOn: day(-4),
    findings:
      "Counted 80 tonnes of cleaned sesame, bagged and stacked on pallets. No sales yet. Two buying points closed for a week, which is why procurement is behind plan.",
    procuredVolumeKg: 80_000,
    soldVolumeKg: 0,
    milestones: [{ milestoneId: firstMilestone.id, completedOn: day(-25) }],
  });
  await evidence.add(
    analyst,
    alphaReport.id,
    fictionalPdf("Alpha warehouse receipt"),
  );
  await reports.submit(analyst, alphaReport.id);
  await reports.verify(verifier, alphaReport.id);
  await reports.publish(verifier, alphaReport.id);
  const [shortfall] = await risks.alerts(db, analyst, alpha.id);
  if (!shortfall) throw new Error("Alpha's shortfall alert was not raised");
  await risks.addRecommendation(analyst, shortfall.id, {
    action:
      "Agree a catch-up buying plan with Alpha for the remaining 20 tonnes before the next visit.",
    responsibleParty: "investee",
    dueOn: day(14),
  });
  const alphaInvestment = alpha.investments[0];
  if (!alphaInvestment) throw new Error("Alpha has no investment");
  await repayments.record(analyst, alphaInvestment.id, {
    amountKobo: 20 * MILLION_NAIRA,
    receivedOn: day(-2),
    reference: "NIP transfer ALPHA-0001",
  });

  // Horizon: 76 of 80 tonnes, written by the analyst and waiting on a verifier.
  const horizon = await create({
    investee: "Horizon Trading",
    investor: "Investor A",
    commodity: "soybeans",
    title: "Horizon soybeans, Kaduna",
    activity:
      "Aggregate soybeans from farmer groups around Kaduna and sell to feed mills in Kaduna and Ibadan.",
    location: "Kaduna",
    principalMillions: 50,
    plannedTonnes: 80,
    procurementNaira: 520_000,
    projectedSaleNaira: 700_000,
    milestones: [
      { title: "Storage lease signed", dueOn: day(20) },
      { title: "All soybeans delivered to mills", dueOn: day(160) },
    ],
  });
  const horizonReport = await reports.create(analyst, horizon.id, {
    title: "Kaduna aggregation centre visit",
    visitedOn: day(-3),
    findings:
      "76 tonnes of soybeans in the aggregation centre, dry and stored off the floor. Moisture readings within the mills' limit.",
    procuredVolumeKg: 76_000,
    soldVolumeKg: 0,
    milestones: [],
  });
  await evidence.add(
    analyst,
    horizonReport.id,
    fictionalPdf("Horizon moisture readings"),
  );
  await reports.submit(analyst, horizonReport.id);

  // Meridian: 58 of 60 tonnes, published and healthy, partly repaid.
  const meridian = await create({
    investee: "Meridian Minerals",
    investor: "Investor B",
    commodity: "lithium",
    title: "Meridian lithium, Nasarawa",
    activity:
      "Buy lithium from licensed artisanal miners in Nasarawa, grade it at the company yard and sell to processors.",
    location: "Nasarawa",
    principalMillions: 60,
    plannedTonnes: 60,
    procurementNaira: 950_000,
    projectedSaleNaira: 1_350_000,
    milestones: [
      { title: "Grading equipment installed", dueOn: day(25) },
      { title: "All lithium sold to processors", dueOn: day(170) },
    ],
  });
  await publishedVisit(meridian.id, {
    title: "First Nasarawa yard visit",
    visitedOn: day(-36),
    findings:
      "30 tonnes delivered to the yard, all with weighbridge tickets. Grading equipment on order.",
    procuredVolumeKg: 30_000,
    soldVolumeKg: 0,
    milestones: [],
  });
  const meridianReport = await reports.create(analyst, meridian.id, {
    title: "Nasarawa yard visit",
    visitedOn: day(-6),
    findings:
      "58 tonnes of graded lithium at the yard, with weighbridge tickets for each delivery. Grading on schedule.",
    procuredVolumeKg: 58_000,
    soldVolumeKg: 0,
    milestones: [],
  });
  await evidence.add(
    analyst,
    meridianReport.id,
    fictionalPdf("Meridian weighbridge tickets"),
  );
  await reports.submit(analyst, meridianReport.id);
  await reports.verify(secondVerifier, meridianReport.id);
  await reports.publish(secondVerifier, meridianReport.id);
  const meridianInvestment = meridian.investments[0];
  if (!meridianInvestment) throw new Error("Meridian has no investment");
  await repayments.record(analyst, meridianInvestment.id, {
    amountKobo: 10 * MILLION_NAIRA,
    receivedOn: day(-1),
    reference: "NIP transfer MERIDIAN-0001",
  });
}
