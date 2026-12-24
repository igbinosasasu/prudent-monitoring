import { Injectable } from "@nestjs/common";
import {
  investments,
  marketPrices,
  milestones,
  monitoringReports,
  repayments,
  reportMilestones,
  reportVersions,
  recommendations,
  riskAlerts,
  transactions,
  user,
  type DatabaseExecutor,
} from "@prudent/db";
import type { RiskAlertDetails } from "@prudent/domain";
import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { visibleTransactions, type AccessScope } from "../access/access-scope";

export interface PublishedVersion {
  versionId: string;
  reportId: string;
  version: number;
  visitedOn: string;
  publishedAt: Date;
  procuredVolumeKg: number;
  soldVolumeKg: number;
  completions: { milestoneId: string; completedOn: string }[];
}

export interface AlertRecord {
  id: string;
  status: "open" | "resolved";
  severity: "warning" | "critical";
  details: RiskAlertDetails;
  openedAt: Date;
  resolvedAt: Date | null;
  reportVersion: { reportId: string; version: number } | null;
  transaction: { id: string; reference: string; title: string };
}

@Injectable()
export class RisksRepository {
  async terms(executor: DatabaseExecutor, transactionId: string) {
    const [row] = await executor
      .select({
        plannedVolumeKg: transactions.plannedVolumeKg,
        shortfallThresholdBps: transactions.shortfallThresholdBps,
        commodityId: transactions.commodityId,
      })
      .from(transactions)
      .where(eq(transactions.id, transactionId));
    if (!row) throw new Error(`Transaction ${transactionId} not found`);
    return row;
  }

  /**
   * Only versions that are published now: a superseded version was replaced
   * by its amendment, so its figures and completions no longer count.
   */
  async publishedVersions(
    executor: DatabaseExecutor,
    transactionId: string,
  ): Promise<PublishedVersion[]> {
    const versions = await executor
      .select({
        versionId: reportVersions.id,
        reportId: monitoringReports.id,
        version: reportVersions.version,
        visitedOn: monitoringReports.visitedOn,
        publishedAt: reportVersions.publishedAt,
        procuredVolumeKg: reportVersions.procuredVolumeKg,
        soldVolumeKg: reportVersions.soldVolumeKg,
      })
      .from(reportVersions)
      .innerJoin(
        monitoringReports,
        eq(monitoringReports.id, reportVersions.reportId),
      )
      .where(
        and(
          eq(monitoringReports.transactionId, transactionId),
          eq(reportVersions.status, "published"),
        ),
      );
    const completions = await this.completions(
      executor,
      versions.map((version) => version.versionId),
    );
    return versions.map((version) => {
      // The database requires a published time on every published version.
      if (!version.publishedAt) {
        throw new Error(`Version ${version.versionId} has no published time`);
      }
      return {
        ...version,
        publishedAt: version.publishedAt,
        completions: completions.get(version.versionId) ?? [],
      };
    });
  }

  async completions(
    executor: DatabaseExecutor,
    versionIds: readonly string[],
  ): Promise<Map<string, { milestoneId: string; completedOn: string }[]>> {
    const byVersion = new Map<
      string,
      { milestoneId: string; completedOn: string }[]
    >();
    if (versionIds.length === 0) return byVersion;
    const rows = await executor
      .select({
        versionId: reportMilestones.reportVersionId,
        milestoneId: reportMilestones.milestoneId,
        completedOn: reportMilestones.completedOn,
      })
      .from(reportMilestones)
      .where(inArray(reportMilestones.reportVersionId, [...versionIds]));
    for (const { versionId, ...completion } of rows) {
      byVersion.set(versionId, [
        ...(byVersion.get(versionId) ?? []),
        completion,
      ]);
    }
    return byVersion;
  }

  milestones(executor: DatabaseExecutor, transactionId: string) {
    return executor
      .select({
        id: milestones.id,
        title: milestones.title,
        dueOn: milestones.dueOn,
        position: milestones.position,
      })
      .from(milestones)
      .where(eq(milestones.transactionId, transactionId))
      .orderBy(asc(milestones.position));
  }

  /** Every investor's principal and repayments: risk is judged on the whole. */
  async ledger(executor: DatabaseExecutor, transactionId: string) {
    const principals = await executor
      .select({ id: investments.id, principalKobo: investments.principalKobo })
      .from(investments)
      .where(eq(investments.transactionId, transactionId));
    const paid =
      principals.length === 0
        ? []
        : await executor
            .select({
              investmentId: repayments.investmentId,
              amountKobo: repayments.amountKobo,
              reversesId: repayments.reversesId,
            })
            .from(repayments)
            .where(
              inArray(
                repayments.investmentId,
                principals.map((investment) => investment.id),
              ),
            );
    return { principals, paid };
  }

  /**
   * The newest naira price. Prices in other currencies would need an exchange
   * rate first, which is not built yet.
   */
  async latestPrice(executor: DatabaseExecutor, commodityId: string) {
    const [row] = await executor
      .select({
        koboPerTonne: marketPrices.amountMinor,
        observedOn: marketPrices.observedOn,
        sourceName: marketPrices.sourceName,
      })
      .from(marketPrices)
      .where(
        and(
          eq(marketPrices.commodityId, commodityId),
          eq(marketPrices.currency, "NGN"),
        ),
      )
      .orderBy(desc(marketPrices.observedOn), desc(marketPrices.fetchedAt))
      .limit(1);
    return row ?? null;
  }

  alerts(executor: DatabaseExecutor, transactionId: string, onlyOpen = false) {
    return this.selectAlerts(
      executor,
      and(
        eq(riskAlerts.transactionId, transactionId),
        onlyOpen ? eq(riskAlerts.status, "open") : undefined,
      ),
    );
  }

  /** Every alert on the transactions the scope may see. */
  visibleAlerts(executor: DatabaseExecutor, scope: AccessScope) {
    return this.selectAlerts(executor, visibleTransactions(scope));
  }

  async visibleAlert(
    executor: DatabaseExecutor,
    scope: AccessScope,
    id: string,
  ) {
    const [alert] = await this.selectAlerts(
      executor,
      and(eq(riskAlerts.id, id), visibleTransactions(scope)),
    );
    return alert ?? null;
  }

  private async selectAlerts(
    executor: DatabaseExecutor,
    where: SQL | undefined,
  ): Promise<AlertRecord[]> {
    const rows = await executor
      .select({
        id: riskAlerts.id,
        status: riskAlerts.status,
        severity: riskAlerts.severity,
        details: riskAlerts.details,
        openedAt: riskAlerts.openedAt,
        resolvedAt: riskAlerts.resolvedAt,
        reportId: reportVersions.reportId,
        version: reportVersions.version,
        transaction: {
          id: transactions.id,
          reference: transactions.reference,
          title: transactions.title,
        },
      })
      .from(riskAlerts)
      .innerJoin(transactions, eq(transactions.id, riskAlerts.transactionId))
      .leftJoin(
        reportVersions,
        eq(reportVersions.id, riskAlerts.reportVersionId),
      )
      .where(where)
      // Open first, then the most recent.
      .orderBy(
        sql`${riskAlerts.status} = 'open' desc`,
        desc(riskAlerts.openedAt),
      );
    return rows.map(({ reportId, version, ...alert }) => ({
      ...alert,
      reportVersion:
        reportId !== null && version !== null ? { reportId, version } : null,
    }));
  }

  async recommendations(
    executor: DatabaseExecutor,
    alertIds: readonly string[],
  ) {
    if (alertIds.length === 0) return [];
    return executor
      .select({
        id: recommendations.id,
        alertId: recommendations.alertId,
        action: recommendations.action,
        responsibleParty: recommendations.responsibleParty,
        dueOn: recommendations.dueOn,
        status: recommendations.status,
        createdBy: user.name,
        createdAt: recommendations.createdAt,
        completedAt: recommendations.completedAt,
      })
      .from(recommendations)
      .innerJoin(user, eq(user.id, recommendations.createdBy))
      .where(inArray(recommendations.alertId, [...alertIds]))
      .orderBy(asc(recommendations.createdAt));
  }

  async recommendation(executor: DatabaseExecutor, id: string) {
    const [row] = await executor
      .select({
        id: recommendations.id,
        alertId: recommendations.alertId,
        status: recommendations.status,
        transactionId: riskAlerts.transactionId,
      })
      .from(recommendations)
      .innerJoin(riskAlerts, eq(riskAlerts.id, recommendations.alertId))
      .where(eq(recommendations.id, id))
      .for("update", { of: recommendations });
    return row ?? null;
  }

  async addRecommendation(
    executor: DatabaseExecutor,
    row: {
      alertId: string;
      action: string;
      responsibleParty: "investor" | "investee" | "prudent";
      dueOn: string;
      createdBy: string;
    },
  ): Promise<string> {
    const [created] = await executor
      .insert(recommendations)
      .values(row)
      .returning({ id: recommendations.id });
    if (!created) throw new Error("Adding a recommendation returned no row");
    return created.id;
  }

  async completeRecommendation(
    executor: DatabaseExecutor,
    id: string,
    completedBy: string,
  ): Promise<void> {
    await executor
      .update(recommendations)
      .set({ status: "completed", completedAt: new Date(), completedBy })
      .where(eq(recommendations.id, id));
  }

  async open(
    executor: DatabaseExecutor,
    alert: {
      transactionId: string;
      severity: "warning" | "critical";
      details: RiskAlertDetails;
      reportVersionId: string | null;
    },
  ): Promise<string> {
    const [row] = await executor
      .insert(riskAlerts)
      .values({ ...alert, kind: alert.details.kind })
      .returning({ id: riskAlerts.id });
    if (!row) throw new Error("Opening an alert returned no row");
    return row.id;
  }

  async refresh(
    executor: DatabaseExecutor,
    id: string,
    changes: {
      severity: "warning" | "critical";
      details: RiskAlertDetails;
      reportVersionId: string | null;
    },
  ): Promise<void> {
    await executor
      .update(riskAlerts)
      .set({ ...changes, updatedAt: new Date() })
      .where(eq(riskAlerts.id, id));
  }

  async resolve(executor: DatabaseExecutor, id: string): Promise<void> {
    const now = new Date();
    await executor
      .update(riskAlerts)
      .set({ status: "resolved", resolvedAt: now, updatedAt: now })
      .where(eq(riskAlerts.id, id));
  }
}
