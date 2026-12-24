import {
  commodities,
  investments,
  monitoringReports,
  organisations,
  repayments,
  transactions,
  user,
} from "../src/schema/index.js";
import type { TestDatabase } from "./database.js";

export const ANALYST_ID = "analyst";
export const VERIFIER_ID = "verifier";

export const millionNaira = (amount: number) => amount * 1_000_000 * 100;

// The smallest set of rows every constraint test can build on: Alpha's
// sesame deal with one investor, one report and two Prudent staff.
export async function seedAlpha(db: TestDatabase) {
  const [investor, investee] = await db
    .insert(organisations)
    .values([
      {
        kind: "investor",
        name: "Investor A",
        sector: "Finance",
        location: "Lagos",
        contactName: "Ada Obi",
        contactEmail: "ada@investor-a.test",
      },
      {
        kind: "investee",
        name: "Alpha Commodities",
        sector: "Agriculture",
        location: "Kano",
        contactName: "Bello Musa",
        contactEmail: "bello@alpha.test",
      },
    ])
    .returning();

  await db.insert(user).values([
    {
      id: ANALYST_ID,
      name: "Analyst",
      email: "analyst@prudent.test",
      role: "prudent_analyst",
    },
    {
      id: VERIFIER_ID,
      name: "Verifier",
      email: "verifier@prudent.test",
      role: "prudent_verifier",
    },
  ]);

  const [sesame] = await db
    .insert(commodities)
    .values({
      slug: "sesame",
      name: "Sesame",
      priceSource: "simulated",
      staleAfterDays: 45,
    })
    .returning();

  const [transaction] = await db
    .insert(transactions)
    .values({
      reference: "PRU-0001",
      investeeId: investee!.id,
      commodityId: sesame!.id,
      title: "Sesame procurement",
      activity: "Procure and aggregate sesame for export",
      location: "Kano",
      plannedVolumeKg: 100_000,
      shortfallThresholdBps: 1_000,
      startsOn: "2026-01-01",
      endsOn: "2026-12-31",
    })
    .returning();

  const [investment] = await db
    .insert(investments)
    .values({
      transactionId: transaction!.id,
      investorId: investor!.id,
      principalKobo: millionNaira(100),
      principalDueOn: "2026-12-31",
      contractStartsOn: "2026-01-01",
      contractEndsOn: "2026-12-31",
    })
    .returning();

  const [report] = await db
    .insert(monitoringReports)
    .values({
      transactionId: transaction!.id,
      title: "March site visit",
      visitedOn: "2026-03-10",
    })
    .returning();

  return {
    investor: investor!,
    investee: investee!,
    transaction: transaction!,
    investment: investment!,
    report: report!,
  };
}

export async function recordRepayment(
  db: TestDatabase,
  investmentId: string,
  amountKobo: number,
  reversesId: string | null = null,
) {
  const [row] = await db
    .insert(repayments)
    .values({
      investmentId,
      amountKobo,
      receivedOn: "2026-06-30",
      reference: reversesId === null ? "Bank transfer" : "Reversal",
      recordedBy: ANALYST_ID,
      reversesId,
    })
    .returning();
  return row!;
}

export function publishedVersion(reportId: string, version: number) {
  return {
    reportId,
    version,
    status: "published" as const,
    findings: "80 tonnes procured and stored",
    procuredVolumeKg: 80_000,
    soldVolumeKg: 0,
    amendmentReason: version === 1 ? null : "Corrected stock count",
    authorId: ANALYST_ID,
    verifierId: VERIFIER_ID,
    verifiedAt: new Date("2026-03-12T10:00:00Z"),
    publishedAt: new Date("2026-03-12T11:00:00Z"),
  };
}
