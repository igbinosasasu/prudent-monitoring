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
import { and, asc, eq, inArray, isNotNull, notInArray, sql } from "drizzle-orm";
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
    investmentId: string;
    amountKobo: number;
    reversesId: string | null;
  }[];
}

export interface MilestoneRecord {
  id: string;
  title: string;
  dueOn: string;
  position: number;
  /** Completion dates from every published report, earliest wins. */
  publishedCompletionDates: string[];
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
        investmentId: repayments.investmentId,
        amountKobo: repayments.amountKobo,
        reversesId: repayments.reversesId,
      })
      .from(repayments)
      .where(
        inArray(
          repayments.investmentId,
          visible.map((investment) => investment.id),
        ),
      );
    return { investments: visible, repayments: paid };
  }

  /** Call only for a transaction the scope can see; milestones carry no amounts. */
  async milestones(
    executor: DatabaseExecutor,
    transactionId: string,
  ): Promise<MilestoneRecord[]> {
    const rows = await executor
      .select({
        id: milestones.id,
        title: milestones.title,
        dueOn: milestones.dueOn,
        position: milestones.position,
        completedOn: reportMilestones.completedOn,
      })
      .from(milestones)
      .leftJoin(
        reportMilestones,
        and(
          eq(reportMilestones.milestoneId, milestones.id),
          inArray(
            reportMilestones.reportVersionId,
            executor
              .select({ id: reportVersions.id })
              .from(reportVersions)
              .where(isNotNull(reportVersions.publishedAt)),
          ),
        ),
      )
      .where(eq(milestones.transactionId, transactionId))
      .orderBy(asc(milestones.position));
    const byId = new Map<string, MilestoneRecord>();
    for (const row of rows) {
      const record = byId.get(row.id) ?? {
        id: row.id,
        title: row.title,
        dueOn: row.dueOn,
        position: row.position,
        publishedCompletionDates: [],
      };
      if (row.completedOn)
        record.publishedCompletionDates.push(row.completedOn);
      byId.set(row.id, record);
    }
    return [...byId.values()];
  }

  /** Superseded versions were published too, so publishedAt is the test. */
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
