import { Injectable } from "@nestjs/common";
import {
  investments,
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
import { alias } from "drizzle-orm/pg-core";
import { and, asc, count, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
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
  /** Set only on a manual risk. */
  manual: {
    title: string;
    finding: string;
    raisedBy: string;
    closedBy: string | null;
    closeNote: string | null;
  } | null;
  transaction: {
    id: string;
    reference: string;
    title: string;
    status: "active" | "completed" | "cancelled";
  };
}

@Injectable()
export class RisksRepository {
  async terms(executor: DatabaseExecutor, transactionId: string) {
    const [row] = await executor
      .select({
        plannedVolumeKg: transactions.plannedVolumeKg,
        shortfallThresholdBps: transactions.shortfallThresholdBps,
        commodityId: transactions.commodityId,
        procurementPriceKoboPerTonne: transactions.procurementPriceKobo,
        projectedSalePriceKoboPerTonne: transactions.projectedSalePriceKobo,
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

  /** Active transactions, or only those in the given commodities. */
  activeTransactions(
    executor: DatabaseExecutor,
    commodityIds?: readonly string[],
  ) {
    return executor
      .select({ id: transactions.id, reference: transactions.reference })
      .from(transactions)
      .where(
        and(
          eq(transactions.status, "active"),
          commodityIds
            ? inArray(transactions.commodityId, [...commodityIds])
            : undefined,
        ),
      )
      .orderBy(asc(transactions.reference));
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

  async transactionStatus(executor: DatabaseExecutor, id: string) {
    const [row] = await executor
      .select({ status: transactions.status })
      .from(transactions)
      .where(eq(transactions.id, id));
    return row?.status ?? null;
  }

  /** Open alerts on the transactions the scope may see. */
  async openCount(
    executor: DatabaseExecutor,
    scope: AccessScope,
  ): Promise<number> {
    const [row] = await executor
      .select({ open: count() })
      .from(riskAlerts)
      .innerJoin(transactions, eq(transactions.id, riskAlerts.transactionId))
      .where(and(eq(riskAlerts.status, "open"), visibleTransactions(scope)));
    return row?.open ?? 0;
  }

  /** The published version of a report on this transaction, if it has one. */
  async publishedVersionOf(
    executor: DatabaseExecutor,
    transactionId: string,
    reportId: string,
  ): Promise<string | null> {
    const [row] = await executor
      .select({ id: reportVersions.id })
      .from(reportVersions)
      .innerJoin(
        monitoringReports,
        eq(monitoringReports.id, reportVersions.reportId),
      )
      .where(
        and(
          eq(monitoringReports.id, reportId),
          eq(monitoringReports.transactionId, transactionId),
          eq(reportVersions.status, "published"),
        ),
      );
    return row?.id ?? null;
  }

  async raise(
    executor: DatabaseExecutor,
    risk: {
      transactionId: string;
      severity: "warning" | "critical";
      reportVersionId: string;
      raisedBy: string;
      title: string;
      finding: string;
    },
  ): Promise<string> {
    // The id is chosen here so the details can carry it: the one-open-alert
    // index then treats each manual risk as its own breach.
    const id = crypto.randomUUID();
    await executor.insert(riskAlerts).values({
      ...risk,
      id,
      kind: "manual",
      details: { kind: "manual", id },
    });
    return id;
  }

  async close(
    executor: DatabaseExecutor,
    id: string,
    closing: { closedBy: string; closeNote: string },
  ): Promise<void> {
    const now = new Date();
    await executor
      .update(riskAlerts)
      .set({ ...closing, status: "resolved", resolvedAt: now, updatedAt: now })
      .where(eq(riskAlerts.id, id));
  }

  private async selectAlerts(
    executor: DatabaseExecutor,
    where: SQL | undefined,
  ): Promise<AlertRecord[]> {
    const raiser = alias(user, "raiser");
    const closer = alias(user, "closer");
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
        title: riskAlerts.title,
        finding: riskAlerts.finding,
        raisedBy: raiser.name,
        closedBy: closer.name,
        closeNote: riskAlerts.closeNote,
        transaction: {
          id: transactions.id,
          reference: transactions.reference,
          title: transactions.title,
          status: transactions.status,
        },
      })
      .from(riskAlerts)
      .innerJoin(transactions, eq(transactions.id, riskAlerts.transactionId))
      .leftJoin(
        reportVersions,
        eq(reportVersions.id, riskAlerts.reportVersionId),
      )
      .leftJoin(raiser, eq(raiser.id, riskAlerts.raisedBy))
      .leftJoin(closer, eq(closer.id, riskAlerts.closedBy))
      .where(where)
      // Open first, then the most recent.
      .orderBy(
        sql`${riskAlerts.status} = 'open' desc`,
        desc(riskAlerts.openedAt),
      );
    return rows.map(
      ({
        reportId,
        version,
        title,
        finding,
        raisedBy,
        closedBy,
        closeNote,
        ...alert
      }) => ({
        ...alert,
        reportVersion:
          reportId !== null && version !== null ? { reportId, version } : null,
        // The database requires all three on a manual risk and none elsewhere.
        manual:
          title !== null && finding !== null && raisedBy !== null
            ? { title, finding, raisedBy, closedBy, closeNote }
            : null,
      }),
    );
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
