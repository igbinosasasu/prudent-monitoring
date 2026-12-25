import { Injectable } from "@nestjs/common";
import { investorExposure } from "@prudent/domain";
import type { AccessScope } from "../access/access-scope";
import { DatabaseConnection } from "../database.connection";
import { RisksService } from "../risks/risks.service";
import { TransactionsService } from "../transactions/transactions.service";
import type {
  AccessEntry,
  ActivityPage,
  ActivityQuery,
  Portfolio,
  PortfolioAction,
  PortfolioTransaction,
} from "./portfolio.types";
import { PortfolioRepository } from "./portfolio.repository";

@Injectable()
export class PortfolioService {
  constructor(
    private readonly connection: DatabaseConnection,
    private readonly portfolio: PortfolioRepository,
    private readonly transactions: TransactionsService,
    private readonly risks: RisksService,
  ) {}

  async read(scope: AccessScope): Promise<Portfolio> {
    const summaries = await this.transactions.list(scope);
    // The same detail the transaction page shows, so the figures agree.
    const [details, alerts] = await Promise.all([
      Promise.all(
        summaries.map((summary) => this.transactions.read(scope, summary.id)),
      ),
      this.risks.visibleAlerts(scope),
    ]);
    const open = alerts.filter((alert) => alert.status === "open");
    const rows = details.map((detail): PortfolioTransaction => {
      const owed = detail.investments
        .filter((investment) => investment.outstandingPrincipalKobo > 0)
        .sort((a, b) => a.principalDueOn.localeCompare(b.principalDueOn));
      const firstDue = owed[0]?.principalDueOn;
      const mine = open.filter((alert) => alert.transaction.id === detail.id);
      return {
        id: detail.id,
        reference: detail.reference,
        title: detail.title,
        investee: detail.investee,
        commodity: detail.commodity.name,
        status: detail.status,
        completedAt: detail.completedAt,
        principalKobo: investorExposure(
          detail.investments.map((i) => i.principalKobo),
        ),
        repaidKobo: investorExposure(
          detail.investments.map((i) => i.repaidKobo),
        ),
        outstandingPrincipalKobo: detail.outstandingPrincipalKobo,
        nextPrincipalDue:
          firstDue === undefined
            ? null
            : {
                dueOn: firstDue,
                amountKobo: investorExposure(
                  owed
                    .filter(
                      (investment) => investment.principalDueOn === firstDue,
                    )
                    .map((investment) => investment.outstandingPrincipalKobo),
                ),
              },
        monitoring: detail.monitoring,
        nextMilestone:
          detail.milestones.find(
            (milestone) => milestone.state !== "completed",
          ) ?? null,
        openAlerts: mine.length,
        criticalAlerts: mine.filter((alert) => alert.severity === "critical")
          .length,
      };
    });
    const responsible = scope.party === "prudent" ? null : scope.party;
    const actions: PortfolioAction[] = open.flatMap((alert) =>
      alert.recommendations
        .filter(
          (recommendation) =>
            recommendation.state !== "completed" &&
            (responsible === null ||
              recommendation.responsibleParty === responsible),
        )
        .map((recommendation) => ({
          ...recommendation,
          alertId: alert.id,
          alertKind: alert.figures.kind,
          transaction: alert.transaction,
        })),
    );
    return {
      principalKobo: investorExposure(rows.map((row) => row.principalKobo)),
      repaidKobo: investorExposure(rows.map((row) => row.repaidKobo)),
      outstandingPrincipalKobo: investorExposure(
        rows.map((row) => row.outstandingPrincipalKobo),
      ),
      openAlerts: open.length,
      criticalAlerts: open.filter((alert) => alert.severity === "critical")
        .length,
      transactions: rows,
      actions: actions.sort((a, b) => a.dueOn.localeCompare(b.dueOn)),
    };
  }

  async activity(query: ActivityQuery): Promise<ActivityPage> {
    const filter = {
      transactionId: query.transactionId,
      withoutSessions: query.withoutSessions ?? false,
    };
    const db = this.connection.db;
    const [rows, total] = await Promise.all([
      this.portfolio.activity(db, filter, {
        limit: query.limit ?? 200,
        offset: query.offset ?? 0,
      }),
      this.portfolio.activityCount(db, filter),
    ]);
    const entries = rows.map((row) => ({
      id: row.id,
      action: row.action,
      at: row.at.toISOString(),
      actor: row.actor,
      transaction:
        row.transactionId !== null &&
        row.reference !== null &&
        row.title !== null
          ? {
              id: row.transactionId,
              reference: row.reference,
              title: row.title,
            }
          : null,
      details: row.details,
    }));
    return { entries, total };
  }

  async access(investeeId: string): Promise<AccessEntry[]> {
    const rows = await this.portfolio.access(this.connection.db, investeeId);
    return rows.map(({ closedAt, ...row }) => ({
      ...row,
      closed: closedAt !== null,
    }));
  }
}
