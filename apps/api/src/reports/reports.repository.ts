import { Injectable } from "@nestjs/common";
import {
  auditEvents,
  evidence,
  milestones,
  monitoringReports,
  reportMilestones,
  reportVersions,
  transactions,
  user,
  type DatabaseExecutor,
} from "@prudent/db";
import { and, asc, desc, eq, inArray, ne, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { visibleTransactions, type AccessScope } from "../access/access-scope";
import type { ReportStatus } from "./report.types";

const verifier = alias(user, "verifier");

/** What investors and investees may ever see of a report. */
export const PUBLIC_STATUSES: readonly ReportStatus[] = [
  "published",
  "superseded",
];
const UNFINISHED: readonly ReportStatus[] = ["draft", "in_review", "verified"];

export interface ReportRecord {
  id: string;
  title: string;
  visitedOn: string;
  transaction: {
    id: string;
    reference: string;
    title: string;
    plannedVolumeKg: number;
    shortfallThresholdBps: number;
    updatedAt: Date;
    status: "active" | "completed" | "cancelled";
  };
}

export interface VersionRecord {
  id: string;
  reportId: string;
  version: number;
  status: ReportStatus;
  findings: string;
  procuredVolumeKg: number;
  soldVolumeKg: number;
  amendmentReason: string | null;
  returnNote: string | null;
  author: { id: string; name: string };
  verifier: { id: string; name: string } | null;
  createdAt: Date;
  updatedAt: Date;
  verifiedAt: Date | null;
  publishedAt: Date | null;
}

export interface Completion {
  milestoneId: string;
  completedOn: string;
}

export interface NewEvidence {
  reportVersionId: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  storageKey: string;
  sha256: string;
  uploadedBy: string;
}

/**
 * Investors and investees never learn that a report exists until one of its
 * versions is published, so a report with only drafts is not found for them.
 */
function visibleReports(scope: AccessScope): SQL | undefined {
  if (scope.party === "prudent") return undefined;
  return sql`exists (select 1 from ${reportVersions} where ${reportVersions.reportId} = ${monitoringReports.id} and ${inArray(reportVersions.status, [...PUBLIC_STATUSES])})`;
}

export function visibleStatuses(scope: AccessScope): SQL | undefined {
  return scope.party === "prudent"
    ? undefined
    : inArray(reportVersions.status, [...PUBLIC_STATUSES]);
}

@Injectable()
export class ReportsRepository {
  async find(
    executor: DatabaseExecutor,
    scope: AccessScope,
    reportId: string,
  ): Promise<ReportRecord | null> {
    const [row] = await executor
      .select({
        id: monitoringReports.id,
        title: monitoringReports.title,
        visitedOn: monitoringReports.visitedOn,
        transaction: {
          id: transactions.id,
          reference: transactions.reference,
          title: transactions.title,
          plannedVolumeKg: transactions.plannedVolumeKg,
          shortfallThresholdBps: transactions.shortfallThresholdBps,
          updatedAt: transactions.updatedAt,
          status: transactions.status,
        },
      })
      .from(monitoringReports)
      .innerJoin(
        transactions,
        eq(transactions.id, monitoringReports.transactionId),
      )
      .where(
        and(
          eq(monitoringReports.id, reportId),
          visibleTransactions(scope),
          visibleReports(scope),
        ),
      );
    return row ?? null;
  }

  /**
   * The report's workflow events, oldest first. Prudent only: they hold
   * sent-back notes and rounds, which never leave Prudent.
   */
  trail(executor: DatabaseExecutor, reportId: string) {
    return executor
      .select({
        action: auditEvents.action,
        details: auditEvents.details,
        at: auditEvents.createdAt,
        actorId: user.id,
        actorName: user.name,
      })
      .from(auditEvents)
      .leftJoin(user, eq(user.id, auditEvents.actorId))
      .where(
        and(
          eq(auditEvents.entityType, "monitoring_report"),
          eq(auditEvents.entityId, reportId),
        ),
      )
      .orderBy(asc(auditEvents.createdAt), asc(auditEvents.id));
  }

  /** Newest first. */
  async versions(
    executor: DatabaseExecutor,
    scope: AccessScope,
    reportIds: readonly string[],
  ): Promise<VersionRecord[]> {
    if (reportIds.length === 0) return [];
    const rows = await executor
      .select({
        id: reportVersions.id,
        reportId: reportVersions.reportId,
        version: reportVersions.version,
        status: reportVersions.status,
        findings: reportVersions.findings,
        procuredVolumeKg: reportVersions.procuredVolumeKg,
        soldVolumeKg: reportVersions.soldVolumeKg,
        amendmentReason: reportVersions.amendmentReason,
        returnNote: reportVersions.returnNote,
        author: { id: user.id, name: user.name },
        verifierId: verifier.id,
        verifierName: verifier.name,
        createdAt: reportVersions.createdAt,
        updatedAt: reportVersions.updatedAt,
        verifiedAt: reportVersions.verifiedAt,
        publishedAt: reportVersions.publishedAt,
      })
      .from(reportVersions)
      .innerJoin(user, eq(user.id, reportVersions.authorId))
      .leftJoin(verifier, eq(verifier.id, reportVersions.verifierId))
      .where(
        and(
          inArray(reportVersions.reportId, [...reportIds]),
          visibleStatuses(scope),
        ),
      )
      .orderBy(desc(reportVersions.version));
    return rows.map(({ verifierId, verifierName, ...row }) => ({
      ...row,
      verifier:
        verifierId !== null && verifierName !== null
          ? { id: verifierId, name: verifierName }
          : null,
    }));
  }

  /**
   * The version still in the workflow, locked until the caller's transaction
   * ends so two people cannot move it at once.
   */
  async lockUnfinished(executor: DatabaseExecutor, reportId: string) {
    const [row] = await executor
      .select({ id: reportVersions.id })
      .from(reportVersions)
      .where(
        and(
          eq(reportVersions.reportId, reportId),
          inArray(reportVersions.status, [...UNFINISHED]),
        ),
      )
      .for("update");
    return row ?? null;
  }

  async completions(executor: DatabaseExecutor, versionIds: readonly string[]) {
    if (versionIds.length === 0) return [];
    return executor
      .select({
        versionId: reportMilestones.reportVersionId,
        milestoneId: reportMilestones.milestoneId,
        title: milestones.title,
        dueOn: milestones.dueOn,
        completedOn: reportMilestones.completedOn,
      })
      .from(reportMilestones)
      .innerJoin(milestones, eq(milestones.id, reportMilestones.milestoneId))
      .where(inArray(reportMilestones.reportVersionId, [...versionIds]))
      .orderBy(asc(milestones.position));
  }

  async evidence(executor: DatabaseExecutor, versionIds: readonly string[]) {
    if (versionIds.length === 0) return [];
    return executor
      .select({
        id: evidence.id,
        versionId: evidence.reportVersionId,
        fileName: evidence.fileName,
        contentType: evidence.contentType,
        sizeBytes: evidence.sizeBytes,
        sha256: evidence.sha256,
        uploadedAt: evidence.createdAt,
      })
      .from(evidence)
      .where(inArray(evidence.reportVersionId, [...versionIds]))
      .orderBy(asc(evidence.createdAt));
  }

  transactionMilestones(executor: DatabaseExecutor, transactionId: string) {
    return executor
      .select({
        id: milestones.id,
        title: milestones.title,
        dueOn: milestones.dueOn,
      })
      .from(milestones)
      .where(eq(milestones.transactionId, transactionId))
      .orderBy(asc(milestones.position));
  }

  forTransaction(
    executor: DatabaseExecutor,
    scope: AccessScope,
    transactionId: string,
  ) {
    return executor
      .select({
        id: monitoringReports.id,
        title: monitoringReports.title,
        visitedOn: monitoringReports.visitedOn,
      })
      .from(monitoringReports)
      .where(
        and(
          eq(monitoringReports.transactionId, transactionId),
          visibleReports(scope),
        ),
      )
      .orderBy(
        desc(monitoringReports.visitedOn),
        desc(monitoringReports.createdAt),
      );
  }

  awaitingVerification(executor: DatabaseExecutor) {
    return executor
      .select({
        reportId: monitoringReports.id,
        title: monitoringReports.title,
        visitedOn: monitoringReports.visitedOn,
        version: reportVersions.version,
        status: reportVersions.status,
        author: user.name,
        movedAt: reportVersions.updatedAt,
        transaction: {
          id: transactions.id,
          reference: transactions.reference,
          title: transactions.title,
        },
      })
      .from(reportVersions)
      .innerJoin(
        monitoringReports,
        eq(monitoringReports.id, reportVersions.reportId),
      )
      .innerJoin(
        transactions,
        eq(transactions.id, monitoringReports.transactionId),
      )
      .innerJoin(user, eq(user.id, reportVersions.authorId))
      .where(inArray(reportVersions.status, ["in_review", "verified"]))
      .orderBy(asc(reportVersions.updatedAt));
  }

  async createReport(
    executor: DatabaseExecutor,
    report: { transactionId: string; title: string; visitedOn: string },
  ): Promise<string> {
    const [row] = await executor
      .insert(monitoringReports)
      .values(report)
      .returning({ id: monitoringReports.id });
    if (!row) throw new Error("Creating a report returned no row");
    return row.id;
  }

  async updateHeading(
    executor: DatabaseExecutor,
    reportId: string,
    heading: { title?: string; visitedOn?: string },
  ): Promise<void> {
    if (heading.title === undefined && heading.visitedOn === undefined) return;
    await executor
      .update(monitoringReports)
      .set(heading)
      .where(eq(monitoringReports.id, reportId));
  }

  async createVersion(
    executor: DatabaseExecutor,
    version: {
      reportId: string;
      version: number;
      findings: string;
      procuredVolumeKg: number;
      soldVolumeKg: number;
      amendmentReason: string | null;
      authorId: string;
    },
  ): Promise<string> {
    const [row] = await executor
      .insert(reportVersions)
      .values(version)
      .returning({ id: reportVersions.id });
    if (!row) throw new Error("Creating a report version returned no row");
    return row.id;
  }

  async updateVersion(
    executor: DatabaseExecutor,
    id: string,
    changes: Partial<{
      status: ReportStatus;
      findings: string;
      procuredVolumeKg: number;
      soldVolumeKg: number;
      returnNote: string | null;
      verifierId: string | null;
      verifiedAt: Date | null;
      publishedAt: Date | null;
    }>,
  ): Promise<void> {
    await executor
      .update(reportVersions)
      .set(changes)
      .where(eq(reportVersions.id, id));
  }

  async supersedePublished(
    executor: DatabaseExecutor,
    reportId: string,
  ): Promise<string | null> {
    const [row] = await executor
      .update(reportVersions)
      .set({ status: "superseded" })
      .where(
        and(
          eq(reportVersions.reportId, reportId),
          eq(reportVersions.status, "published"),
        ),
      )
      .returning({ id: reportVersions.id });
    return row?.id ?? null;
  }

  async replaceCompletions(
    executor: DatabaseExecutor,
    versionId: string,
    completions: readonly Completion[],
  ): Promise<void> {
    await executor
      .delete(reportMilestones)
      .where(eq(reportMilestones.reportVersionId, versionId));
    if (completions.length === 0) return;
    await executor.insert(reportMilestones).values(
      completions.map((completion) => ({
        ...completion,
        reportVersionId: versionId,
      })),
    );
  }

  /** An amendment starts with the same files; the stored bytes are shared. */
  async copyEvidence(
    executor: DatabaseExecutor,
    fromVersionId: string,
    toVersionId: string,
  ): Promise<void> {
    const rows = await executor
      .select({
        fileName: evidence.fileName,
        contentType: evidence.contentType,
        sizeBytes: evidence.sizeBytes,
        storageKey: evidence.storageKey,
        sha256: evidence.sha256,
        uploadedBy: evidence.uploadedBy,
      })
      .from(evidence)
      .where(eq(evidence.reportVersionId, fromVersionId));
    if (rows.length === 0) return;
    await executor
      .insert(evidence)
      .values(rows.map((row) => ({ ...row, reportVersionId: toVersionId })));
  }

  async addEvidence(
    executor: DatabaseExecutor,
    file: NewEvidence,
  ): Promise<string> {
    const [row] = await executor
      .insert(evidence)
      .values(file)
      .returning({ id: evidence.id });
    if (!row) throw new Error("Saving evidence returned no row");
    return row.id;
  }

  /** The file and the version and report it belongs to, if the scope may see it. */
  async findEvidence(
    executor: DatabaseExecutor,
    scope: AccessScope,
    evidenceId: string,
  ) {
    const [row] = await executor
      .select({
        id: evidence.id,
        reportId: monitoringReports.id,
        transactionId: transactions.id,
        versionId: reportVersions.id,
        fileName: evidence.fileName,
        contentType: evidence.contentType,
        sizeBytes: evidence.sizeBytes,
        storageKey: evidence.storageKey,
        sha256: evidence.sha256,
      })
      .from(evidence)
      .innerJoin(
        reportVersions,
        eq(reportVersions.id, evidence.reportVersionId),
      )
      .innerJoin(
        monitoringReports,
        eq(monitoringReports.id, reportVersions.reportId),
      )
      .innerJoin(
        transactions,
        eq(transactions.id, monitoringReports.transactionId),
      )
      .where(
        and(
          eq(evidence.id, evidenceId),
          visibleTransactions(scope),
          visibleStatuses(scope),
        ),
      );
    return row ?? null;
  }

  async removeEvidence(
    executor: DatabaseExecutor,
    evidenceId: string,
  ): Promise<void> {
    await executor.delete(evidence).where(eq(evidence.id, evidenceId));
  }

  async storageKeyInUse(
    executor: DatabaseExecutor,
    storageKey: string,
    exceptEvidenceId: string,
  ): Promise<boolean> {
    const [row] = await executor
      .select({ id: evidence.id })
      .from(evidence)
      .where(
        and(
          eq(evidence.storageKey, storageKey),
          ne(evidence.id, exceptEvidenceId),
        ),
      )
      .limit(1);
    return row !== undefined;
  }

  async evidenceCount(
    executor: DatabaseExecutor,
    versionId: string,
  ): Promise<number> {
    const [row] = await executor
      .select({ count: sql<number>`count(*)::int` })
      .from(evidence)
      .where(eq(evidence.reportVersionId, versionId));
    return row?.count ?? 0;
  }
}
