import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import type { DatabaseExecutor } from "@prudent/db";
import {
  alertSeverity,
  breachKey,
  currentReport,
  investorExposure,
  isCalendarDate,
  lagosToday,
  milestoneCompletedOn,
  milestoneState,
  outstandingPrincipal,
  priceFallBps,
  procurementShortfallBps,
  recommendationState,
  riskBreaches,
  stockCover,
  unsoldVolumeKg,
  visitHistory,
  type RuleAlertDetails,
} from "@prudent/domain";
import type { AccessScope } from "../access/access-scope";
import { PriceReader, priceUsed } from "../market/price-reader";
import type { PrudentScope } from "../access/access.decorators";
import { InvalidFieldsException } from "../http/invalid-fields";
import { COMPLETED } from "../transactions/completed";
import { AuditService } from "../audit/audit.service";
import { DatabaseConnection } from "../database.connection";
import type {
  AlertFigures,
  AlertView,
  Breach,
  CloseRiskInput,
  RaiseRiskInput,
  RecommendationInput,
  RiskPicture,
} from "./risk.types";
import {
  RisksRepository,
  type AlertRecord,
  type PublishedVersion,
} from "./risks.repository";

const ALERT_NOT_FOUND = "Alert not found.";

/** A version about to be published, in place of its report's current one. */
export type Candidate = PublishedVersion;

interface Assessment {
  picture: RiskPicture;
  breaches: RuleAlertDetails[];
  currentVersionId: string | null;
  /** Everything owed across every investor: risk is judged on the whole deal. */
  outstandingKobo: number;
  /** Procured and sold at each published visit, by visit date. */
  visits: {
    reportId: string;
    visitedOn: string;
    procuredVolumeKg: number;
    soldVolumeKg: number;
  }[];
}

/** Rules raise and resolve their own alerts; a manual risk is a person's. */
function isRuleAlert(
  alert: AlertRecord,
): alert is AlertRecord & { details: RuleAlertDetails } {
  return alert.details.kind !== "manual";
}

@Injectable()
export class RisksService {
  private readonly logger = new Logger(RisksService.name);

  constructor(
    private readonly connection: DatabaseConnection,
    private readonly risks: RisksRepository,
    private readonly audit: AuditService,
    private readonly prices: PriceReader,
  ) {}

  /**
   * Evaluates every active transaction, or only those in the given
   * commodities, each in its own database transaction, so one failure is
   * logged and the rest still run.
   */
  async evaluateActive(
    executor: DatabaseExecutor,
    commodityIds?: readonly string[],
  ): Promise<{ checked: number; failed: number }> {
    const active = await this.risks.activeTransactions(executor, commodityIds);
    let failed = 0;
    for (const transaction of active) {
      try {
        await this.connection.db.transaction((own) =>
          this.evaluate(own, transaction.id),
        );
      } catch (error) {
        failed += 1;
        this.logger.error(
          `Risk check failed for ${transaction.reference}: ${error instanceof Error ? error.stack : String(error)}`,
        );
      }
    }
    return { checked: active.length, failed };
  }

  /**
   * The figures and breaches as they stand, or as they would stand with the
   * candidate published. Publishing and its preview both come through here.
   */
  async assess(
    executor: DatabaseExecutor,
    transactionId: string,
    candidate?: Candidate,
  ): Promise<Assessment> {
    const terms = await this.risks.terms(executor, transactionId);
    // One after another: this often runs inside a database transaction,
    // whose single connection runs one query at a time.
    const stored = await this.risks.publishedVersions(executor, transactionId);
    const milestoneRows = await this.risks.milestones(executor, transactionId);
    const ledger = await this.risks.ledger(executor, transactionId);
    const today = lagosToday(new Date());
    const current = await this.prices.current(
      executor,
      terms.commodityId,
      today,
    );
    const price = current && priceUsed(current);
    const published = candidate
      ? [
          ...stored.filter(
            (version) => version.reportId !== candidate.reportId,
          ),
          candidate,
        ]
      : stored;
    const report = currentReport(published);
    const outstanding = investorExposure(
      ledger.principals.map((investment) =>
        outstandingPrincipal(
          investment.principalKobo,
          ledger.paid.filter((paid) => paid.investmentId === investment.id),
        ),
      ),
    );
    const milestones = milestoneRows.map((milestone) => {
      const completedOn = milestoneCompletedOn(
        published.flatMap((version) =>
          version.completions
            .filter((completion) => completion.milestoneId === milestone.id)
            .map((completion) => completion.completedOn),
        ),
      );
      return {
        ...milestone,
        completedOn,
        state: milestoneState(milestone.dueOn, completedOn, today),
      };
    });
    const breaches = riskBreaches({
      plannedVolumeKg: terms.plannedVolumeKg,
      thresholdBps: terms.shortfallThresholdBps,
      procurementKoboPerTonne: terms.procurementPriceKoboPerTonne,
      projectedSaleKoboPerTonne: terms.projectedSalePriceKoboPerTonne,
      report,
      price,
      outstandingPrincipalKobo: outstanding,
      milestones,
      today,
    });
    return {
      currentVersionId: report?.versionId ?? null,
      breaches,
      outstandingKobo: outstanding,
      visits: visitHistory(published).map((version) => ({
        reportId: version.reportId,
        visitedOn: version.visitedOn,
        procuredVolumeKg: version.procuredVolumeKg,
        soldVolumeKg: version.soldVolumeKg,
      })),
      picture: {
        figures: {
          currentReport: report && {
            id: report.reportId,
            version: report.version,
            visitedOn: report.visitedOn,
          },
          plannedVolumeKg: terms.plannedVolumeKg,
          procuredVolumeKg: report?.procuredVolumeKg ?? null,
          soldVolumeKg: report?.soldVolumeKg ?? null,
          shortfallBps: report
            ? procurementShortfallBps(
                terms.plannedVolumeKg,
                report.procuredVolumeKg,
              )
            : null,
          shortfallThresholdBps: terms.shortfallThresholdBps,
          cover: stockCover({
            hasPublishedReport: report !== null,
            unsoldVolumeKg: report
              ? unsoldVolumeKg(report.procuredVolumeKg, report.soldVolumeKg)
              : 0,
            priceKoboPerTonne: price?.koboPerTonne ?? null,
            outstandingPrincipalKobo: outstanding,
          }),
          price: current,
        },
        milestones,
        alerts: breaches.map((details) => breach(details, true)),
      },
    };
  }

  /**
   * Brings the transaction's alerts in line with the rules: one open alert per
   * breach, refreshed with the latest inputs, resolved once the breach clears.
   * Runs inside the caller's transaction; opening and resolving are the
   * system's own acts, so they are audited without an actor.
   */
  async evaluate(
    executor: DatabaseExecutor,
    transactionId: string,
  ): Promise<void> {
    const { breaches, currentVersionId } = await this.assess(
      executor,
      transactionId,
    );
    const open = new Map(
      (await this.risks.alerts(executor, transactionId, true))
        .filter(isRuleAlert)
        .map((alert) => [breachKey(alert.details), alert]),
    );
    for (const details of breaches) {
      const changes = {
        severity: alertSeverity(details),
        details,
        // An overdue milestone comes from the calendar, not from a report.
        reportVersionId:
          details.kind === "milestone_overdue" ? null : currentVersionId,
      };
      const existing = open.get(breachKey(details));
      open.delete(breachKey(details));
      if (existing) {
        await this.risks.refresh(executor, existing.id, changes);
        continue;
      }
      const id = await this.risks.open(executor, { transactionId, ...changes });
      await this.audit.record(executor, {
        actorId: null,
        action: "risk_alert.opened",
        entityType: "risk_alert",
        entityId: id,
        transactionId,
        details: { severity: changes.severity, inputs: details },
      });
    }
    for (const cleared of open.values()) {
      await this.risks.resolve(executor, cleared.id);
      await this.audit.record(executor, {
        actorId: null,
        action: "risk_alert.resolved",
        entityType: "risk_alert",
        entityId: cleared.id,
        transactionId,
        details: { kind: cleared.details.kind },
      });
    }
  }

  /**
   * A completed transaction has nothing left for the rules to watch, so their
   * open alerts close. A manual risk stays until a verifier closes it.
   */
  async resolveAll(
    executor: DatabaseExecutor,
    transactionId: string,
  ): Promise<void> {
    const open = await this.risks.alerts(executor, transactionId, true);
    for (const alert of open.filter(isRuleAlert)) {
      await this.risks.resolve(executor, alert.id);
      await this.audit.record(executor, {
        actorId: null,
        action: "risk_alert.resolved",
        entityType: "risk_alert",
        entityId: alert.id,
        transactionId,
        details: { kind: alert.details.kind, reason: "transaction_completed" },
      });
    }
  }

  /** The caller must already have checked the transaction is visible. */
  async alerts(
    executor: DatabaseExecutor,
    scope: AccessScope,
    transactionId: string,
  ): Promise<AlertView[]> {
    return this.views(
      executor,
      scope,
      await this.risks.alerts(executor, transactionId),
    );
  }

  /** Every alert the person may see, open first. */
  async visibleAlerts(scope: AccessScope): Promise<AlertView[]> {
    const { db } = this.connection;
    return this.views(db, scope, await this.risks.visibleAlerts(db, scope));
  }

  /** Open alerts on the transactions the person may see. */
  openCount(scope: AccessScope): Promise<number> {
    return this.risks.openCount(this.connection.db, scope);
  }

  /**
   * A risk no rule can see, such as a leaking warehouse. It must come from a
   * published report, so nothing unverified reaches an investor.
   */
  raise(
    scope: PrudentScope,
    transactionId: string,
    input: RaiseRiskInput,
  ): Promise<AlertView> {
    return this.connection.db.transaction(async (executor) => {
      const status = await this.risks.transactionStatus(
        executor,
        transactionId,
      );
      if (status === null)
        throw new NotFoundException("Transaction not found.");
      if (status === "completed") throw new ConflictException(COMPLETED);
      const reportVersionId = await this.risks.publishedVersionOf(
        executor,
        transactionId,
        input.reportId,
      );
      if (reportVersionId === null) {
        throw new InvalidFieldsException([
          {
            path: "reportId",
            message:
              "Choose a published report on this transaction: a risk must come from verified findings.",
          },
        ]);
      }
      const title = input.title.trim();
      const finding = input.finding.trim();
      const id = await this.risks.raise(executor, {
        transactionId,
        severity: input.severity,
        reportVersionId,
        raisedBy: scope.userId,
        title,
        finding,
      });
      await this.audit.record(executor, {
        actorId: scope.userId,
        action: "risk_alert.raised",
        entityType: "risk_alert",
        entityId: id,
        transactionId,
        details: {
          title,
          finding,
          severity: input.severity,
          reportId: input.reportId,
        },
      });
      return this.viewOf(executor, scope, id);
    });
  }

  /** Only a verifier closes a manual risk, and says why. */
  close(
    scope: PrudentScope,
    alertId: string,
    input: CloseRiskInput,
  ): Promise<AlertView> {
    return this.connection.db.transaction(async (executor) => {
      const alert = await this.risks.visibleAlert(executor, scope, alertId);
      if (!alert) throw new NotFoundException(ALERT_NOT_FOUND);
      if (alert.manual === null) {
        throw new ConflictException(
          "A rule raised this alert, so it resolves by itself once the rule no longer fires.",
        );
      }
      if (alert.status !== "open") {
        throw new ConflictException("This risk is already closed.");
      }
      const note = input.note.trim();
      await this.risks.close(executor, alertId, {
        closedBy: scope.userId,
        closeNote: note,
      });
      await this.audit.record(executor, {
        actorId: scope.userId,
        action: "risk_alert.closed",
        entityType: "risk_alert",
        entityId: alertId,
        transactionId: alert.transaction.id,
        details: { note },
      });
      return this.viewOf(executor, scope, alertId);
    });
  }

  private async viewOf(
    executor: DatabaseExecutor,
    scope: PrudentScope,
    alertId: string,
  ): Promise<AlertView> {
    const alert = await this.risks.visibleAlert(executor, scope, alertId);
    if (!alert) throw new Error("Alert missing after a change");
    const [view] = await this.views(executor, scope, [alert]);
    if (!view) throw new Error("Alert view missing");
    return view;
  }

  addRecommendation(
    scope: PrudentScope,
    alertId: string,
    input: RecommendationInput,
  ): Promise<AlertView> {
    return this.connection.db.transaction(async (executor) => {
      const alert = await this.risks.visibleAlert(executor, scope, alertId);
      if (!alert) throw new NotFoundException(ALERT_NOT_FOUND);
      if (alert.transaction.status === "completed") {
        throw new ConflictException(COMPLETED);
      }
      if (alert.status !== "open") {
        throw new ConflictException(
          "This alert is resolved, so it takes no new recommendations.",
        );
      }
      if (!isCalendarDate(input.dueOn)) {
        throw new InvalidFieldsException([
          { path: "dueOn", message: "Enter a real date." },
        ]);
      }
      if (input.dueOn < lagosToday(new Date())) {
        throw new InvalidFieldsException([
          { path: "dueOn", message: "The due date cannot be in the past." },
        ]);
      }
      const id = await this.risks.addRecommendation(executor, {
        alertId,
        action: input.action,
        responsibleParty: input.responsibleParty,
        dueOn: input.dueOn,
        createdBy: scope.userId,
      });
      await this.audit.record(executor, {
        actorId: scope.userId,
        action: "recommendation.added",
        entityType: "recommendation",
        entityId: id,
        transactionId: alert.transaction.id,
        details: { alertId, ...input },
      });
      const [view] = await this.views(executor, scope, [alert]);
      if (!view) throw new Error("Alert view missing");
      return view;
    });
  }

  completeRecommendation(
    scope: PrudentScope,
    recommendationId: string,
  ): Promise<AlertView> {
    return this.connection.db.transaction(async (executor) => {
      const recommendation = await this.risks.recommendation(
        executor,
        recommendationId,
      );
      if (!recommendation)
        throw new NotFoundException("Recommendation not found.");
      if (recommendation.status === "completed") {
        throw new ConflictException(
          "This recommendation is already completed.",
        );
      }
      await this.risks.completeRecommendation(
        executor,
        recommendationId,
        scope.userId,
      );
      await this.audit.record(executor, {
        actorId: scope.userId,
        action: "recommendation.completed",
        entityType: "recommendation",
        entityId: recommendationId,
        transactionId: recommendation.transactionId,
        details: { alertId: recommendation.alertId },
      });
      const alert = await this.risks.visibleAlert(
        executor,
        scope,
        recommendation.alertId,
      );
      if (!alert) throw new Error("Alert missing for a recommendation");
      const [view] = await this.views(executor, scope, [alert]);
      if (!view) throw new Error("Alert view missing");
      return view;
    });
  }

  private async views(
    executor: DatabaseExecutor,
    scope: AccessScope,
    records: readonly AlertRecord[],
  ): Promise<AlertView[]> {
    const today = lagosToday(new Date());
    const actions = await this.risks.recommendations(
      executor,
      records.map((record) => record.id),
    );
    return records.map((record) => ({
      id: record.id,
      transaction: record.transaction,
      status: record.status,
      openedAt: record.openedAt.toISOString(),
      resolvedAt: record.resolvedAt?.toISOString() ?? null,
      reportVersion: record.reportVersion,
      raisedBy: record.manual
        ? { kind: "prudent" as const, name: record.manual.raisedBy }
        : { kind: "rule" as const },
      closing:
        record.manual?.closedBy && record.manual.closeNote
          ? { by: record.manual.closedBy, note: record.manual.closeNote }
          : null,
      severity: record.severity,
      figures: record.manual
        ? {
            kind: "manual" as const,
            title: record.manual.title,
            finding: record.manual.finding,
          }
        : isRuleAlert(record)
          ? figuresOf(record.details, scope.party !== "investor")
          : manualWithoutFinding(record.id),
      recommendations: actions
        .filter((action) => action.alertId === record.id)
        .map((action) => ({
          id: action.id,
          action: action.action,
          responsibleParty: action.responsibleParty,
          dueOn: action.dueOn,
          state: recommendationState(
            action.status === "completed",
            action.dueOn,
            today,
          ),
          createdBy: action.createdBy,
          createdAt: action.createdAt.toISOString(),
          completedAt: action.completedAt?.toISOString() ?? null,
        })),
    }));
  }
}

function breach(details: RuleAlertDetails, showOutstanding: boolean): Breach {
  return {
    severity: alertSeverity(details),
    figures: figuresOf(details, showOutstanding),
  };
}

// The database requires a manual risk's finding, so this means a row was
// changed outside the application.
function manualWithoutFinding(id: string): never {
  throw new Error(`Manual risk ${id} has no finding`);
}

function figuresOf(
  details: RuleAlertDetails,
  showOutstanding: boolean,
): AlertFigures {
  switch (details.kind) {
    case "procurement_shortfall":
      return {
        ...details,
        shortfallBps: procurementShortfallBps(
          details.plannedVolumeKg,
          details.procuredVolumeKg,
        ),
      };
    case "low_stock_cover": {
      const { outstandingPrincipalKobo, ...rest } = details;
      const cover = stockCover({
        hasPublishedReport: true,
        unsoldVolumeKg: details.unsoldVolumeKg,
        priceKoboPerTonne: details.price.koboPerTonne,
        outstandingPrincipalKobo,
      });
      return {
        ...rest,
        coverHundredths: cover.known ? cover.coverHundredths : 0,
        ...(showOutstanding ? { outstandingPrincipalKobo } : {}),
      };
    }
    case "milestone_overdue":
      return details;
    case "price_below_plan":
      return {
        ...details,
        belowPlanBps: priceFallBps(
          details.price.koboPerTonne,
          details.projectedSaleKoboPerTonne,
        ),
      };
  }
}
