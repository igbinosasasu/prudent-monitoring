import { Injectable } from "@nestjs/common";
import {
  auditEvents,
  investments,
  organisations,
  transactions,
  user,
  type DatabaseExecutor,
} from "@prudent/db";
import { and, asc, count, desc, eq, notLike } from "drizzle-orm";

type ActivityFilter = { transactionId?: string; withoutSessions: boolean };
type Page = { limit: number; offset: number };

function activityWhere(filter: ActivityFilter) {
  return and(
    filter.transactionId
      ? eq(auditEvents.transactionId, filter.transactionId)
      : undefined,
    // auth.signed_in and auth.signed_out
    filter.withoutSessions ? notLike(auditEvents.action, "auth.%") : undefined,
  );
}

@Injectable()
export class PortfolioRepository {
  activity(executor: DatabaseExecutor, filter: ActivityFilter, page: Page) {
    return (
      executor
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
        .where(activityWhere(filter))
        // The id breaks ties, so events written in the same instant keep one
        // order and never repeat or vanish between pages.
        .orderBy(desc(auditEvents.createdAt), desc(auditEvents.id))
        .limit(page.limit)
        .offset(page.offset)
    );
  }

  async activityCount(
    executor: DatabaseExecutor,
    filter: ActivityFilter,
  ): Promise<number> {
    const [row] = await executor
      .select({ total: count() })
      .from(auditEvents)
      .where(activityWhere(filter));
    return row?.total ?? 0;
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
