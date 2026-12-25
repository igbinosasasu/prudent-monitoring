import { Injectable } from "@nestjs/common";
import {
  commodities,
  investments,
  milestones,
  monitoringReports,
  organisations,
  repayments,
  reportMilestones,
  reportVersions,
  transactions,
  type DatabaseExecutor,
} from "@prudent/db";
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  notInArray,
  sql,
} from "drizzle-orm";
import {
  visibleInvestments,
  visibleTransactions,
  type AccessScope,
} from "../access/access-scope";
import { DatabaseConnection } from "../database.connection";
import type {
  InvestmentInput,
  MilestoneInput,
  TransactionStatus,
  TransactionTermsInput,
} from "./transaction.types";

export interface TransactionRecord {
  id: string;
  reference: string;
  title: string;
  activity: string;
  location: string;
  startsOn: string;
  endsOn: string;
  status: TransactionStatus;
  completedAt: Date | null;
  plannedVolumeKg: number;
  procurementPriceKoboPerTonne: number | null;
  projectedSalePriceKoboPerTonne: number | null;
  shortfallThresholdBps: number;
  investee: { id: string; name: string };
  commodity: { id: string; slug: string; name: string };
}

export interface InvestmentRecord {
  id: string;
  transactionId: string;
  investor: { id: string; name: string };
  principalKobo: number;
  principalDueOn: string;
  contractStartsOn: string;
  contractEndsOn: string;
  closedAt: Date | null;
}

export interface InvestmentLedger {
  investments: InvestmentRecord[];
  repayments: {
    id: string;
    investmentId: string;
    amountKobo: number;
    receivedOn: string;
    reference: string;
    reversesId: string | null;
    reason: string | null;
    recordedAt: Date;
  }[];
}

@Injectable()
export class TransactionsRepository {
  constructor(private readonly connection: DatabaseConnection) {}

  list(scope: AccessScope): Promise<TransactionRecord[]> {
    return this.select(this.connection.db, visibleTransactions(scope));
  }

  async find(
    executor: DatabaseExecutor,
    scope: AccessScope,
    id: string,
  ): Promise<TransactionRecord | null> {
    const [record] = await this.select(
      executor,
      and(visibleTransactions(scope), eq(transactions.id, id)),
    );
    return record ?? null;
  }

  /** The investments and repayments behind each transaction's figures. */
  async ledger(
    executor: DatabaseExecutor,
    scope: AccessScope,
    transactionIds: readonly string[],
  ): Promise<InvestmentLedger> {
    if (transactionIds.length === 0) return { investments: [], repayments: [] };
    const visible = await executor
      .select({
        id: investments.id,
        transactionId: investments.transactionId,
        investor: { id: organisations.id, name: organisations.name },
        principalKobo: investments.principalKobo,
        principalDueOn: investments.principalDueOn,
        contractStartsOn: investments.contractStartsOn,
        contractEndsOn: investments.contractEndsOn,
        closedAt: investments.closedAt,
      })
      .from(investments)
      .innerJoin(organisations, eq(organisations.id, investments.investorId))
      .where(
        and(
          inArray(investments.transactionId, [...transactionIds]),
          visibleInvestments(scope),
        ),
      )
      .orderBy(asc(organisations.name));
    if (visible.length === 0) return { investments: [], repayments: [] };
    const paid = await executor
      .select({
        id: repayments.id,
        investmentId: repayments.investmentId,
        amountKobo: repayments.amountKobo,
        receivedOn: repayments.receivedOn,
        reference: repayments.reference,
        reversesId: repayments.reversesId,
        reason: repayments.reason,
        recordedAt: repayments.createdAt,
      })
      .from(repayments)
      .where(
        inArray(
          repayments.investmentId,
          visible.map((investment) => investment.id),
        ),
      )
      .orderBy(asc(repayments.receivedOn), asc(repayments.createdAt));
    return { investments: visible, repayments: paid };
  }

  /** Call only for a transaction the scope can see; milestones carry no amounts. */
  /** Superseded versions were published too, so publishedAt is the test. */
  /** Titles of the given milestones that a report version mentions. */
  async milestonesInReports(
    executor: DatabaseExecutor,
    milestoneIds: readonly string[],
  ): Promise<string[]> {
    if (milestoneIds.length === 0) return [];
    const rows = await executor
      .selectDistinct({ title: milestones.title })
      .from(reportMilestones)
      .innerJoin(milestones, eq(milestones.id, reportMilestones.milestoneId))
      .where(inArray(reportMilestones.milestoneId, [...milestoneIds]));
    return rows.map((row) => row.title);
  }

  async hasPublishedReport(
    executor: DatabaseExecutor,
    transactionId: string,
  ): Promise<boolean> {
    const [row] = await executor
      .select({ id: reportVersions.id })
      .from(reportVersions)
      .innerJoin(
        monitoringReports,
        eq(monitoringReports.id, reportVersions.reportId),
      )
      .where(
        and(
          eq(monitoringReports.transactionId, transactionId),
          isNotNull(reportVersions.publishedAt),
        ),
      )
      .limit(1);
    return row !== undefined;
  }

  async isCompleted(
    executor: DatabaseExecutor,
    transactionId: string,
  ): Promise<boolean> {
    const [row] = await executor
      .select({ status: transactions.status })
      .from(transactions)
      .where(eq(transactions.id, transactionId));
    return row?.status === "completed";
  }

  async openInvestmentCount(
    executor: DatabaseExecutor,
    transactionId: string,
  ): Promise<number> {
    const [row] = await executor
      .select({ open: count() })
      .from(investments)
      .where(
        and(
          eq(investments.transactionId, transactionId),
          isNull(investments.closedAt),
        ),
      );
    return row?.open ?? 0;
  }

  /** Titles of reports with a version still being written or checked. */
  async unfinishedReportTitles(
    executor: DatabaseExecutor,
    transactionId: string,
  ): Promise<string[]> {
    const rows = await executor
      .selectDistinct({ title: monitoringReports.title })
      .from(reportVersions)
      .innerJoin(
        monitoringReports,
        eq(monitoringReports.id, reportVersions.reportId),
      )
      .where(
        and(
          eq(monitoringReports.transactionId, transactionId),
          inArray(reportVersions.status, ["draft", "in_review", "verified"]),
        ),
      );
    return rows.map((row) => row.title);
  }

  async complete(
    executor: DatabaseExecutor,
    transactionId: string,
  ): Promise<void> {
    const now = new Date();
    await executor
      .update(transactions)
      .set({ status: "completed", completedAt: now, updatedAt: now })
      .where(eq(transactions.id, transactionId));
  }

  /** An investee's newest transactions first, with what a new deal may copy. */
  async pastDeals(investeeId: string, limit: number) {
    const { db } = this.connection;
    const deals = await db
      .select({
        id: transactions.id,
        reference: transactions.reference,
        title: transactions.title,
        commodity: { id: commodities.id, name: commodities.name },
        startsOn: transactions.startsOn,
        status: transactions.status,
        location: transactions.location,
        activity: transactions.activity,
        shortfallThresholdBps: transactions.shortfallThresholdBps,
      })
      .from(transactions)
      .innerJoin(commodities, eq(commodities.id, transactions.commodityId))
      .where(eq(transactions.investeeId, investeeId))
      .orderBy(desc(transactions.startsOn), desc(transactions.createdAt))
      .limit(limit);
    if (deals.length === 0) return [];
    const ids = deals.map((deal) => deal.id);
    const [investors, titles] = await Promise.all([
      db
        .select({
          transactionId: investments.transactionId,
          id: organisations.id,
          name: organisations.name,
        })
        .from(investments)
        .innerJoin(organisations, eq(organisations.id, investments.investorId))
        .where(inArray(investments.transactionId, ids))
        .orderBy(asc(investments.createdAt), asc(investments.id)),
      db
        .select({
          transactionId: milestones.transactionId,
          title: milestones.title,
        })
        .from(milestones)
        .where(inArray(milestones.transactionId, ids))
        .orderBy(asc(milestones.position)),
    ]);
    return deals.map((deal) => ({
      ...deal,
      investors: investors
        .filter((row) => row.transactionId === deal.id)
        .map(({ id, name }) => ({ id, name })),
      milestoneTitles: titles
        .filter((row) => row.transactionId === deal.id)
        .map((row) => row.title),
    }));
  }

  /**
   * Holds the transaction row until the change commits, so two edits cannot
   * interleave. Prudent only reaches this, so no scope is needed.
   */
  async lockForChange(
    executor: DatabaseExecutor,
    id: string,
  ): Promise<boolean> {
    const [row] = await executor
      .select({ id: transactions.id })
      .from(transactions)
      .where(eq(transactions.id, id))
      .for("update");
    return row !== undefined;
  }

  async commodityExists(
    executor: DatabaseExecutor,
    id: string,
  ): Promise<boolean> {
    const [row] = await executor
      .select({ id: commodities.id })
      .from(commodities)
      .where(eq(commodities.id, id));
    return row !== undefined;
  }

  async create(
    executor: DatabaseExecutor,
    terms: TransactionTermsInput & { investeeId: string },
  ): Promise<{ id: string; reference: string }> {
    const {
      procurementPriceKoboPerTonne,
      projectedSalePriceKoboPerTonne,
      ...rest
    } = terms;
    const [row] = await executor
      .insert(transactions)
      .values({
        ...rest,
        procurementPriceKobo: procurementPriceKoboPerTonne,
        projectedSalePriceKobo: projectedSalePriceKoboPerTonne,
      })
      .returning({ id: transactions.id, reference: transactions.reference });
    if (!row) throw new Error("Insert returned no transaction");
    return row;
  }

  async updateTerms(
    executor: DatabaseExecutor,
    id: string,
    terms: Partial<TransactionTermsInput>,
  ): Promise<void> {
    await executor
      .update(transactions)
      .set({ ...columnsOf(terms), updatedAt: new Date() })
      .where(eq(transactions.id, id));
  }

  async addInvestments(
    executor: DatabaseExecutor,
    transactionId: string,
    added: readonly InvestmentInput[],
  ): Promise<void> {
    if (added.length === 0) return;
    await executor
      .insert(investments)
      .values(added.map((investment) => ({ ...investment, transactionId })));
  }

  async updateInvestment(
    executor: DatabaseExecutor,
    id: string,
    changes: InvestmentInput,
  ): Promise<void> {
    await executor
      .update(investments)
      .set({ ...changes, updatedAt: new Date() })
      .where(eq(investments.id, id));
  }

  async removeInvestments(
    executor: DatabaseExecutor,
    ids: readonly string[],
  ): Promise<void> {
    if (ids.length === 0) return;
    await executor.delete(investments).where(inArray(investments.id, [...ids]));
  }

  /** Ids of the investments, among those given, that have any repayment. */
  async investmentsWithRepayments(
    executor: DatabaseExecutor,
    ids: readonly string[],
  ): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const rows = await executor
      .selectDistinct({ id: repayments.investmentId })
      .from(repayments)
      .where(inArray(repayments.investmentId, [...ids]));
    return new Set(rows.map((row) => row.id));
  }

  async addMilestones(
    executor: DatabaseExecutor,
    transactionId: string,
    added: readonly (MilestoneInput & { position: number })[],
  ): Promise<void> {
    if (added.length === 0) return;
    await executor
      .insert(milestones)
      .values(added.map((milestone) => ({ ...milestone, transactionId })));
  }

  /**
   * Rewrites the kept milestones and removes the rest. Positions are unique
   * per transaction, so kept rows first move clear of 1..n, then into place.
   */
  async replaceMilestones(
    executor: DatabaseExecutor,
    transactionId: string,
    kept: readonly (MilestoneInput & { id: string; position: number })[],
  ): Promise<void> {
    const keptIds = kept.map((milestone) => milestone.id);
    await executor
      .delete(milestones)
      .where(
        and(
          eq(milestones.transactionId, transactionId),
          keptIds.length > 0 ? notInArray(milestones.id, keptIds) : undefined,
        ),
      );
    if (kept.length === 0) return;
    await executor
      .update(milestones)
      .set({ position: sql`${milestones.position} + 100000` })
      .where(eq(milestones.transactionId, transactionId));
    for (const milestone of kept) {
      await executor
        .update(milestones)
        .set({
          title: milestone.title,
          dueOn: milestone.dueOn,
          position: milestone.position,
          updatedAt: new Date(),
        })
        .where(eq(milestones.id, milestone.id));
    }
  }

  private select(
    executor: DatabaseExecutor,
    condition: ReturnType<typeof and>,
  ) {
    return executor
      .select({
        id: transactions.id,
        reference: transactions.reference,
        title: transactions.title,
        activity: transactions.activity,
        location: transactions.location,
        startsOn: transactions.startsOn,
        endsOn: transactions.endsOn,
        status: transactions.status,
        completedAt: transactions.completedAt,
        plannedVolumeKg: transactions.plannedVolumeKg,
        procurementPriceKoboPerTonne: transactions.procurementPriceKobo,
        projectedSalePriceKoboPerTonne: transactions.projectedSalePriceKobo,
        shortfallThresholdBps: transactions.shortfallThresholdBps,
        investee: { id: organisations.id, name: organisations.name },
        commodity: {
          id: commodities.id,
          slug: commodities.slug,
          name: commodities.name,
        },
      })
      .from(transactions)
      .innerJoin(organisations, eq(organisations.id, transactions.investeeId))
      .innerJoin(commodities, eq(commodities.id, transactions.commodityId))
      .where(condition)
      .orderBy(asc(transactions.reference));
  }
}

// The API names prices per tonne; the columns predate that wording.
function columnsOf(terms: Partial<TransactionTermsInput>) {
  const {
    procurementPriceKoboPerTonne,
    projectedSalePriceKoboPerTonne,
    ...rest
  } = terms;
  return {
    ...rest,
    ...(procurementPriceKoboPerTonne !== undefined && {
      procurementPriceKobo: procurementPriceKoboPerTonne,
    }),
    ...(projectedSalePriceKoboPerTonne !== undefined && {
      projectedSalePriceKobo: projectedSalePriceKoboPerTonne,
    }),
  };
}
