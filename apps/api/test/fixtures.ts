import {
  commodities,
  investments,
  organisations,
  repayments,
  transactions,
  user,
  type Database,
} from "@prudent/db";
import { eq } from "drizzle-orm";

const millionNaira = (amount: number) => amount * 1_000_000 * 100;

export const REFERENCES = {
  alpha: "PRU-0001",
  horizon: "PRU-0002",
  meridian: "PRU-0003",
  // Two investors in one deal, to prove neither sees the other.
  shared: "PRU-0004",
  // Fully repaid and closed, to prove the investor keeps access.
  closed: "PRU-0005",
} as const;

export const AMOUNTS = {
  alphaOutstanding: millionNaira(80),
  horizonOutstanding: millionNaira(50),
  meridianOutstanding: millionNaira(50),
  sharedInvestorA: millionNaira(30),
  sharedInvestorB: millionNaira(45),
};

async function idOf<T extends { id: string }>(
  rows: Promise<T[]>,
  what: string,
) {
  const [row] = await rows;
  if (!row) throw new Error(`Seed has no ${what}`);
  return row.id;
}

/**
 * The brief's three sample deals plus two that exist only to test access.
 * Transactions are not part of the seed, so the tests write them directly.
 */
export async function createTestTransactions(db: Database): Promise<void> {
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
  const analystId = await idOf(
    db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, "analyst@prudent.example")),
    "analyst",
  );

  const investorA = await organisation("Investor A");
  const investorB = await organisation("Investor B");

  const deals = [
    {
      reference: REFERENCES.alpha,
      investee: "Alpha Commodities",
      commodity: "sesame",
      stakes: [{ investor: investorA, principal: 100, repaid: 20 }],
    },
    {
      reference: REFERENCES.horizon,
      investee: "Horizon Trading",
      commodity: "soybeans",
      stakes: [{ investor: investorA, principal: 50, repaid: 0 }],
    },
    {
      reference: REFERENCES.meridian,
      investee: "Meridian Minerals",
      commodity: "lithium",
      stakes: [{ investor: investorB, principal: 60, repaid: 10 }],
    },
    {
      reference: REFERENCES.shared,
      investee: "Horizon Trading",
      commodity: "soybeans",
      stakes: [
        { investor: investorA, principal: 30, repaid: 0 },
        { investor: investorB, principal: 45, repaid: 0 },
      ],
    },
    {
      reference: REFERENCES.closed,
      investee: "Meridian Minerals",
      commodity: "lithium",
      stakes: [
        { investor: investorB, principal: 20, repaid: 20, closed: true },
      ],
    },
  ];

  for (const deal of deals) {
    const [transaction] = await db
      .insert(transactions)
      .values({
        investeeId: await organisation(deal.investee),
        commodityId: await commodity(deal.commodity),
        title: `${deal.investee} ${deal.commodity}`,
        activity: `Procure and sell ${deal.commodity}`,
        location: "Nigeria",
        plannedVolumeKg: 100_000,
        shortfallThresholdBps: 1_000,
        startsOn: "2026-01-01",
        endsOn: "2026-12-31",
      })
      .returning({ id: transactions.id, reference: transactions.reference });
    // The database numbers references, so the deals must be created in order.
    if (transaction?.reference !== deal.reference) {
      throw new Error(
        `Expected ${deal.reference}, got ${transaction?.reference}`,
      );
    }

    for (const stake of deal.stakes) {
      const [investment] = await db
        .insert(investments)
        .values({
          transactionId: transaction.id,
          investorId: stake.investor,
          principalKobo: millionNaira(stake.principal),
          principalDueOn: "2026-12-31",
          contractStartsOn: "2026-01-01",
          contractEndsOn: "2026-12-31",
          closedAt: "closed" in stake ? new Date("2026-11-30T12:00:00Z") : null,
        })
        .returning({ id: investments.id });
      if (!investment) throw new Error(`Could not invest in ${deal.reference}`);
      if (stake.repaid > 0) {
        await db.insert(repayments).values({
          investmentId: investment.id,
          amountKobo: millionNaira(stake.repaid),
          receivedOn: "2026-06-30",
          reference: "Bank transfer",
          recordedBy: analystId,
        });
      }
    }
  }
}
