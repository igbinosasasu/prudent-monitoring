import { Injectable } from "@nestjs/common";
import {
  commodities,
  investments,
  organisations,
  repayments,
  transactions,
} from "@prudent/db";
import { and, asc, eq, inArray } from "drizzle-orm";
import {
  visibleInvestments,
  visibleTransactions,
  type AccessScope,
} from "../access/access-scope";
import { DatabaseConnection } from "../database.connection";

export interface TransactionRecord {
  id: string;
  reference: string;
  title: string;
  activity: string;
  location: string;
  startsOn: string;
  endsOn: string;
  status: "active" | "completed" | "cancelled";
  investee: { id: string; name: string };
  commodity: { slug: string; name: string };
}

export interface InvestmentLedger {
  investments: { id: string; transactionId: string; principalKobo: number }[];
  repayments: {
    investmentId: string;
    amountKobo: number;
    reversesId: string | null;
  }[];
}

@Injectable()
export class TransactionsRepository {
  constructor(private readonly connection: DatabaseConnection) {}

  list(scope: AccessScope): Promise<TransactionRecord[]> {
    return this.select(visibleTransactions(scope));
  }

  async find(
    scope: AccessScope,
    id: string,
  ): Promise<TransactionRecord | null> {
    const [record] = await this.select(
      and(visibleTransactions(scope), eq(transactions.id, id)),
    );
    return record ?? null;
  }

  /** The investments and repayments behind each transaction's figures. */
  async ledger(
    scope: AccessScope,
    transactionIds: readonly string[],
  ): Promise<InvestmentLedger> {
    if (transactionIds.length === 0) return { investments: [], repayments: [] };
    const { db } = this.connection;
    const visible = await db
      .select({
        id: investments.id,
        transactionId: investments.transactionId,
        principalKobo: investments.principalKobo,
      })
      .from(investments)
      .where(
        and(
          inArray(investments.transactionId, [...transactionIds]),
          visibleInvestments(scope),
        ),
      );
    if (visible.length === 0) return { investments: [], repayments: [] };
    const paid = await db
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

  private select(condition: ReturnType<typeof and>) {
    return this.connection.db
      .select({
        id: transactions.id,
        reference: transactions.reference,
        title: transactions.title,
        activity: transactions.activity,
        location: transactions.location,
        startsOn: transactions.startsOn,
        endsOn: transactions.endsOn,
        status: transactions.status,
        investee: { id: organisations.id, name: organisations.name },
        commodity: { slug: commodities.slug, name: commodities.name },
      })
      .from(transactions)
      .innerJoin(organisations, eq(organisations.id, transactions.investeeId))
      .innerJoin(commodities, eq(commodities.id, transactions.commodityId))
      .where(condition)
      .orderBy(asc(transactions.reference));
  }
}
