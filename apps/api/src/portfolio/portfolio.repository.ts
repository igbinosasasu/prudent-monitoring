import { Injectable } from "@nestjs/common";
import {
  auditEvents,
  investments,
  organisations,
  transactions,
  user,
  type DatabaseExecutor,
} from "@prudent/db";
import { asc, desc, eq } from "drizzle-orm";

@Injectable()
export class PortfolioRepository {
  activity(
    executor: DatabaseExecutor,
    filter: { transactionId?: string; limit: number },
  ) {
    return executor
      .select({
        id: auditEvents.id,
        action: auditEvents.action,
        at: auditEvents.createdAt,
        actor: user.name,
        transactionId: transactions.id,
        reference: transactions.reference,
        title: transactions.title,
        details: auditEvents.details,
      })
      .from(auditEvents)
      .leftJoin(user, eq(user.id, auditEvents.actorId))
      .leftJoin(transactions, eq(transactions.id, auditEvents.transactionId))
      .where(
        filter.transactionId
          ? eq(auditEvents.transactionId, filter.transactionId)
          : undefined,
      )
      .orderBy(desc(auditEvents.createdAt))
      .limit(filter.limit);
  }

  /** Every investor with access to the investee's records, and on what terms. */
  access(executor: DatabaseExecutor, investeeId: string) {
    return executor
      .select({
        transaction: {
          id: transactions.id,
          reference: transactions.reference,
          title: transactions.title,
        },
        investor: { id: organisations.id, name: organisations.name },
        contractStartsOn: investments.contractStartsOn,
        contractEndsOn: investments.contractEndsOn,
        closedAt: investments.closedAt,
      })
      .from(investments)
      .innerJoin(transactions, eq(transactions.id, investments.transactionId))
      .innerJoin(organisations, eq(organisations.id, investments.investorId))
      .where(eq(transactions.investeeId, investeeId))
      .orderBy(asc(transactions.reference), asc(organisations.name));
  }
}
