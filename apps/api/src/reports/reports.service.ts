import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { DatabaseExecutor } from "@prudent/db";
import {
  lagosToday,
  reportPermissions,
  reportProblems,
  reportTimeline,
  submissionRound,
  type Permission,
  type ReportAction,
} from "@prudent/domain";
import type { AccessScope } from "../access/access-scope";
import type { PrudentScope } from "../access/access.decorators";
import { AuditService } from "../audit/audit.service";
import { DatabaseConnection } from "../database.connection";
import type { FieldProblem } from "../http/error-body";
import { InvalidFieldsException } from "../http/invalid-fields";
import { RisksService } from "../risks/risks.service";
import { TransactionsRepository } from "../transactions/transactions.repository";
import { COMPLETED, refuseWhenCompleted } from "../transactions/completed";
import type {
  ActionState,
  AmendmentInput,
  AwaitingVerification,
  CreateReportInput,
  PublishPreview,
  ReportActions,
  ReportContentInput,
  ReportDetail,
  ReportEvent,
  ReportSummary,
  ReportVersionView,
  SendBackInput,
  UpdateDraftInput,
} from "./report.types";
import {
  ReportsRepository,
  type ReportRecord,
  type VersionRecord,
} from "./reports.repository";

const REPORT_NOT_FOUND = "Report not found.";
const TRANSACTION_NOT_FOUND = "Transaction not found.";
const HEADING_FIXED =
  "The title and visit date are fixed once the report is first submitted.";
const TERMS_CHANGED =
  "The transaction's terms changed after this version was verified. Send it back so it can be checked against the new terms.";

@Injectable()
export class ReportsService {
  constructor(
    private readonly connection: DatabaseConnection,
    private readonly reports: ReportsRepository,
    private readonly transactions: TransactionsRepository,
    private readonly risks: RisksService,
    private readonly audit: AuditService,
  ) {}

  async forTransaction(
    scope: AccessScope,
    transactionId: string,
  ): Promise<ReportSummary[]> {
    const { db } = this.connection;
    if (!(await this.transactions.find(db, scope, transactionId))) {
      throw new NotFoundException(TRANSACTION_NOT_FOUND);
    }
    const reports = await this.reports.forTransaction(db, scope, transactionId);
    const assessment = await this.risks.assess(db, transactionId);
    const versions = await this.reports.versions(
      db,
      scope,
      reports.map((report) => report.id),
    );
    const currentId = assessment.picture.figures.currentReport?.id;
    return reports.flatMap((report) => {
      const latest = versions.find((version) => version.reportId === report.id);
      if (!latest) return [];
      return [
        {
          ...report,
          current: report.id === currentId,
          latest: {
            version: latest.version,
            status: latest.status,
            procuredVolumeKg: latest.procuredVolumeKg,
            soldVolumeKg: latest.soldVolumeKg,
            author: latest.author.name,
          },
        },
      ];
    });
  }

  async awaitingVerification(): Promise<AwaitingVerification[]> {
    const rows = await this.reports.awaitingVerification(this.connection.db);
    return rows.flatMap((row) =>
      row.status === "in_review" || row.status === "verified"
        ? [{ ...row, status: row.status, movedAt: row.movedAt.toISOString() }]
        : [],
    );
  }

  read(scope: AccessScope, reportId: string): Promise<ReportDetail> {
    return this.detail(this.connection.db, scope, reportId);
  }

  async create(
    scope: PrudentScope,
    transactionId: string,
    input: CreateReportInput,
  ): Promise<ReportDetail> {
    const reportId = await this.connection.db.transaction(async (tx) => {
      if (!(await this.transactions.find(tx, scope, transactionId))) {
        throw new NotFoundException(TRANSACTION_NOT_FOUND);
      }
      await refuseWhenCompleted(tx, this.transactions, transactionId);
      await this.checkContent(tx, transactionId, input.visitedOn, input);
      const id = await this.reports.createReport(tx, {
        transactionId,
        title: input.title,
        visitedOn: input.visitedOn,
      });
      const versionId = await this.reports.createVersion(tx, {
        reportId: id,
        version: 1,
        findings: input.findings,
        procuredVolumeKg: input.procuredVolumeKg,
        soldVolumeKg: input.soldVolumeKg,
        amendmentReason: null,
        authorId: scope.userId,
      });
      await this.reports.replaceCompletions(tx, versionId, input.milestones);
      await this.record(tx, scope, "report.created", id, transactionId, {
        version: 1,
        after: input,
      });
      return id;
    });
    return this.read(scope, reportId);
  }

  async updateDraft(
    scope: PrudentScope,
    reportId: string,
    changes: UpdateDraftInput,
  ): Promise<ReportDetail> {
    await this.inWorkflow(
      scope,
      reportId,
      "edit",
      async (tx, report, draft) => {
        if (
          draft.version > 1 &&
          (changes.title !== undefined || changes.visitedOn !== undefined)
        ) {
          throw new InvalidFieldsException([
            {
              path: changes.title !== undefined ? "title" : "visitedOn",
              message: HEADING_FIXED,
            },
          ]);
        }
        const before = await this.contentOf(tx, draft);
        const after: ReportContentInput = {
          findings: changes.findings ?? before.findings,
          procuredVolumeKg: changes.procuredVolumeKg ?? before.procuredVolumeKg,
          soldVolumeKg: changes.soldVolumeKg ?? before.soldVolumeKg,
          milestones: changes.milestones ?? before.milestones,
        };
        await this.checkContent(
          tx,
          report.transaction.id,
          changes.visitedOn ?? report.visitedOn,
          after,
        );
        await this.reports.updateHeading(tx, reportId, {
          title: changes.title,
          visitedOn: changes.visitedOn,
        });
        await this.reports.updateVersion(tx, draft.id, {
          findings: after.findings,
          procuredVolumeKg: after.procuredVolumeKg,
          soldVolumeKg: after.soldVolumeKg,
        });
        if (changes.milestones) {
          await this.reports.replaceCompletions(
            tx,
            draft.id,
            changes.milestones,
          );
        }
        await this.record(
          tx,
          scope,
          "report.draft_updated",
          reportId,
          report.transaction.id,
          {
            version: draft.version,
            before: {
              title: report.title,
              visitedOn: report.visitedOn,
              ...before,
            },
            after: {
              title: changes.title ?? report.title,
              visitedOn: changes.visitedOn ?? report.visitedOn,
              ...after,
            },
          },
        );
      },
    );
    return this.read(scope, reportId);
  }

  async submit(scope: PrudentScope, reportId: string): Promise<ReportDetail> {
    await this.inWorkflow(
      scope,
      reportId,
      "submit",
      async (tx, report, draft) => {
        await this.reports.updateVersion(tx, draft.id, {
          status: "in_review",
          returnNote: null,
        });
        await this.record(
          tx,
          scope,
          "report.submitted",
          reportId,
          report.transaction.id,
          {
            version: draft.version,
          },
        );
      },
    );
    return this.read(scope, reportId);
  }

  async verify(scope: PrudentScope, reportId: string): Promise<ReportDetail> {
    await this.inWorkflow(
      scope,
      reportId,
      "verify",
      async (tx, report, version) => {
        await this.reports.updateVersion(tx, version.id, {
          status: "verified",
          verifierId: scope.userId,
          verifiedAt: new Date(),
        });
        await this.record(
          tx,
          scope,
          "report.verified",
          reportId,
          report.transaction.id,
          {
            version: version.version,
          },
        );
      },
    );
    return this.read(scope, reportId);
  }

  async sendBack(
    scope: PrudentScope,
    reportId: string,
    input: SendBackInput,
  ): Promise<ReportDetail> {
    await this.inWorkflow(
      scope,
      reportId,
      "sendBack",
      async (tx, report, version) => {
        await this.reports.updateVersion(tx, version.id, {
          status: "draft",
          verifierId: null,
          verifiedAt: null,
          returnNote: input.note,
        });
        await this.record(
          tx,
          scope,
          "report.sent_back",
          reportId,
          report.transaction.id,
          {
            version: version.version,
            from: version.status,
            note: input.note,
          },
        );
      },
    );
    return this.read(scope, reportId);
  }

  /**
   * One database transaction: the transaction row is locked as a change to
   * its terms locks it, so the two queue instead of passing each other.
   */
  async publish(scope: PrudentScope, reportId: string): Promise<ReportDetail> {
    await this.inWorkflow(
      scope,
      reportId,
      "publish",
      async (tx, report, version) => {
        // A verifier checked this version against the terms as they were then.
        if (
          version.verifiedAt &&
          report.transaction.updatedAt > version.verifiedAt
        ) {
          throw new ConflictException(TERMS_CHANGED);
        }
        const superseded = await this.reports.supersedePublished(tx, reportId);
        await this.reports.updateVersion(tx, version.id, {
          status: "published",
          publishedAt: new Date(),
        });
        await this.record(
          tx,
          scope,
          "report.published",
          reportId,
          report.transaction.id,
          {
            version: version.version,
            supersededVersionId: superseded,
          },
        );
        await this.risks.evaluate(tx, report.transaction.id);
      },
    );
    return this.read(scope, reportId);
  }

  async preview(
    scope: PrudentScope,
    reportId: string,
  ): Promise<PublishPreview> {
    const { db } = this.connection;
    const { report, unfinished, permissions } = await this.state(
      db,
      scope,
      reportId,
    );
    requirePermission(permissions.preview);
    if (!unfinished)
      throw new Error("A verified version is required to preview");
    const completions = await this.reports.completions(db, [unfinished.id]);
    const before = await this.risks.assess(db, report.transaction.id);
    const after = await this.risks.assess(db, report.transaction.id, {
      versionId: unfinished.id,
      reportId,
      version: unfinished.version,
      visitedOn: report.visitedOn,
      publishedAt: new Date(),
      procuredVolumeKg: unfinished.procuredVolumeKg,
      soldVolumeKg: unfinished.soldVolumeKg,
      completions: completions.map(({ milestoneId, completedOn }) => ({
        milestoneId,
        completedOn,
      })),
    });
    return { before: before.picture, after: after.picture };
  }

  async amend(
    scope: PrudentScope,
    reportId: string,
    input: AmendmentInput,
  ): Promise<ReportDetail> {
    const { db } = this.connection;
    await db.transaction(async (tx) => {
      const report = await this.reports.find(tx, scope, reportId);
      if (!report) throw new NotFoundException(REPORT_NOT_FOUND);
      await this.transactions.lockForChange(tx, report.transaction.id);
      await refuseWhenCompleted(tx, this.transactions, report.transaction.id);
      const { versions, permissions } = await this.state(tx, scope, reportId);
      requirePermission(permissions.amend);
      const published = versions.find(
        (version) => version.status === "published",
      );
      const newest = versions[0];
      if (!published || !newest)
        throw new Error("Amending needs a published version");
      const versionId = await this.reports.createVersion(tx, {
        reportId,
        version: newest.version + 1,
        findings: published.findings,
        procuredVolumeKg: published.procuredVolumeKg,
        soldVolumeKg: published.soldVolumeKg,
        amendmentReason: input.reason,
        authorId: scope.userId,
      });
      const completions = await this.reports.completions(tx, [published.id]);
      await this.reports.replaceCompletions(
        tx,
        versionId,
        completions.map(({ milestoneId, completedOn }) => ({
          milestoneId,
          completedOn,
        })),
      );
      await this.reports.copyEvidence(tx, published.id, versionId);
      await this.record(
        tx,
        scope,
        "report.amendment_started",
        reportId,
        report.transaction.id,
        {
          version: newest.version + 1,
          amends: published.version,
          reason: input.reason,
        },
      );
    });
    return this.read(scope, reportId);
  }

  /**
   * Locks the transaction and the version in the workflow, checks the person
   * may take the action now, then runs the change, all in one transaction.
   */
  async inWorkflow(
    scope: PrudentScope,
    reportId: string,
    action: ReportAction,
    change: (
      tx: DatabaseExecutor,
      report: ReportRecord,
      version: VersionRecord,
    ) => Promise<void>,
  ): Promise<void> {
    await this.connection.db.transaction(async (tx) => {
      const found = await this.reports.find(tx, scope, reportId);
      if (!found) throw new NotFoundException(REPORT_NOT_FOUND);
      await this.transactions.lockForChange(tx, found.transaction.id);
      await this.reports.lockUnfinished(tx, reportId);
      // Read again under the locks: the status may have moved while waiting.
      const { report, unfinished, permissions } = await this.state(
        tx,
        scope,
        reportId,
      );
      requirePermission(permissions[action]);
      if (!unfinished)
        throw new Error(`No version in the workflow for ${action}`);
      await change(tx, report, unfinished);
    });
  }

  private async state(
    executor: DatabaseExecutor,
    scope: PrudentScope,
    reportId: string,
  ) {
    const report = await this.reports.find(executor, scope, reportId);
    if (!report) throw new NotFoundException(REPORT_NOT_FOUND);
    const versions = await this.reports.versions(executor, scope, [reportId]);
    const unfinished = versions.find(isUnfinished) ?? null;
    return {
      report,
      versions,
      unfinished,
      permissions: permissionsFor(scope, versions),
    };
  }

  private async detail(
    executor: DatabaseExecutor,
    scope: AccessScope,
    reportId: string,
  ): Promise<ReportDetail> {
    const report = await this.reports.find(executor, scope, reportId);
    if (!report) throw new NotFoundException(REPORT_NOT_FOUND);
    const versions = await this.reports.versions(executor, scope, [reportId]);
    const ids = versions.map((version) => version.id);
    // One after another: this also runs inside workflow transactions.
    const completions = await this.reports.completions(executor, ids);
    const files = await this.reports.evidence(executor, ids);
    const milestones = await this.reports.transactionMilestones(
      executor,
      report.transaction.id,
    );
    const assessment = await this.risks.assess(executor, report.transaction.id);
    return {
      id: report.id,
      title: report.title,
      visitedOn: report.visitedOn,
      transaction: {
        id: report.transaction.id,
        reference: report.transaction.reference,
        title: report.transaction.title,
        plannedVolumeKg: report.transaction.plannedVolumeKg,
        shortfallThresholdBps: report.transaction.shortfallThresholdBps,
        milestones,
      },
      current: assessment.picture.figures.currentReport?.id === report.id,
      versions: versions.map((version): ReportVersionView => ({
        id: version.id,
        version: version.version,
        status: version.status,
        findings: version.findings,
        procuredVolumeKg: version.procuredVolumeKg,
        soldVolumeKg: version.soldVolumeKg,
        amendmentReason: version.amendmentReason,
        returnNote: scope.party === "prudent" ? version.returnNote : null,
        author: version.author,
        verifier: version.verifier,
        createdAt: version.createdAt.toISOString(),
        updatedAt: version.updatedAt.toISOString(),
        verifiedAt: version.verifiedAt?.toISOString() ?? null,
        publishedAt: version.publishedAt?.toISOString() ?? null,
        milestones: completions
          .filter((completion) => completion.versionId === version.id)
          .map((completion) => ({
            milestoneId: completion.milestoneId,
            title: completion.title,
            dueOn: completion.dueOn,
            completedOn: completion.completedOn,
          })),
        evidence: files
          .filter((file) => file.versionId === version.id)
          .map((file) => ({
            id: file.id,
            fileName: file.fileName,
            contentType: file.contentType,
            sizeBytes: file.sizeBytes,
            sha256: file.sha256,
            uploadedAt: file.uploadedAt.toISOString(),
          })),
      })),
      actions:
        scope.party === "prudent"
          ? actionsView(
              permissionsFor(scope, versions),
              report.transaction.status === "completed",
            )
          : null,
      ...(scope.party === "prudent"
        ? await this.prudentHistory(executor, reportId, versions)
        : { history: publishedHistory(versions), round: null }),
    };
  }

  private async prudentHistory(
    executor: DatabaseExecutor,
    reportId: string,
    versions: readonly VersionRecord[],
  ): Promise<Pick<ReportDetail, "history" | "round">> {
    const trail = (await this.reports.trail(executor, reportId)).flatMap(
      (row) => {
        const version = row.details["version"];
        return typeof version === "number" ? [{ ...row, version }] : [];
      },
    );
    const unfinished = versions.find(isUnfinished);
    const round = unfinished ? submissionRound(trail, unfinished.version) : 0;
    return {
      history: reportTimeline(trail).map((entry) => ({
        kind: entry.kind,
        version: entry.version,
        at: entry.at.toISOString(),
        by:
          entry.actorId && entry.actorName
            ? { id: entry.actorId, name: entry.actorName }
            : null,
        round: entry.round,
        note: textOf(
          entry.details[entry.kind === "sent_back" ? "note" : "reason"],
        ),
      })),
      round: round > 0 ? round : null,
    };
  }

  private async contentOf(
    executor: DatabaseExecutor,
    version: VersionRecord,
  ): Promise<ReportContentInput> {
    const completions = await this.reports.completions(executor, [version.id]);
    return {
      findings: version.findings,
      procuredVolumeKg: version.procuredVolumeKg,
      soldVolumeKg: version.soldVolumeKg,
      milestones: completions.map(({ milestoneId, completedOn }) => ({
        milestoneId,
        completedOn,
      })),
    };
  }

  private async checkContent(
    executor: DatabaseExecutor,
    transactionId: string,
    visitedOn: string,
    content: ReportContentInput,
  ): Promise<void> {
    const problems: FieldProblem[] = reportProblems(
      {
        visitedOn,
        procuredVolumeKg: content.procuredVolumeKg,
        soldVolumeKg: content.soldVolumeKg,
        completions: content.milestones,
      },
      lagosToday(new Date()),
    ).map(({ path, problem }) => ({ path, message: problem }));
    const own = new Set(
      (await this.reports.transactionMilestones(executor, transactionId)).map(
        (milestone) => milestone.id,
      ),
    );
    content.milestones.forEach((completion, index) => {
      if (!own.has(completion.milestoneId)) {
        problems.push({
          path: `milestones.${index}.milestoneId`,
          message: "This milestone belongs to another transaction.",
        });
      }
    });
    if (problems.length > 0) throw new InvalidFieldsException(problems);
  }

  private record(
    executor: DatabaseExecutor,
    scope: PrudentScope,
    action: string,
    reportId: string,
    transactionId: string,
    details: Record<string, unknown>,
  ): Promise<void> {
    return this.audit.record(executor, {
      actorId: scope.userId,
      action,
      entityType: "monitoring_report",
      entityId: reportId,
      transactionId,
      details,
    });
  }
}

type UnfinishedRecord = VersionRecord & {
  status: "draft" | "in_review" | "verified";
};

function isUnfinished(version: VersionRecord): version is UnfinishedRecord {
  return (
    version.status === "draft" ||
    version.status === "in_review" ||
    version.status === "verified"
  );
}

function permissionsFor(
  scope: PrudentScope,
  versions: readonly VersionRecord[],
): Record<ReportAction, Permission> {
  const unfinished = versions.find(isUnfinished);
  return reportPermissions(
    scope,
    unfinished
      ? {
          version: unfinished.version,
          status: unfinished.status,
          authorId: unfinished.author.id,
          authorName: unfinished.author.name,
        }
      : null,
    versions.some((version) => version.status === "published"),
  );
}

function requirePermission(permission: Permission): void {
  if (permission.allowed) return;
  throw permission.kind === "forbidden"
    ? new ForbiddenException(permission.reason)
    : new ConflictException(permission.reason);
}

function actionsView(
  permissions: Record<ReportAction, Permission>,
  completed: boolean,
): ReportActions {
  const view = (permission: Permission): ActionState =>
    permission.allowed
      ? { allowed: true, reason: null }
      : { allowed: false, reason: permission.reason };
  return {
    edit: view(permissions.edit),
    submit: view(permissions.submit),
    verify: view(permissions.verify),
    sendBack: view(permissions.sendBack),
    publish: view(permissions.publish),
    preview: view(permissions.preview),
    amend: completed
      ? { allowed: false, reason: COMPLETED }
      : view(permissions.amend),
  };
}

/**
 * What investors and investees may know of a report's history, built from
 * the published versions they already receive: never notes or rounds.
 */
function publishedHistory(versions: readonly VersionRecord[]): ReportEvent[] {
  return [...versions].reverse().flatMap((version): ReportEvent[] => [
    {
      kind: version.version === 1 ? "created" : "amendment_started",
      version: version.version,
      at: version.createdAt.toISOString(),
      by: version.author,
      round: null,
      note: version.amendmentReason,
    },
    ...(version.verifier && version.verifiedAt
      ? [
          {
            kind: "verified" as const,
            version: version.version,
            at: version.verifiedAt.toISOString(),
            by: version.verifier,
            round: null,
            note: null,
          },
        ]
      : []),
    ...(version.publishedAt
      ? [
          {
            kind: "published" as const,
            version: version.version,
            at: version.publishedAt.toISOString(),
            by: null,
            round: null,
            note: null,
          },
        ]
      : []),
  ]);
}

function textOf(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}
