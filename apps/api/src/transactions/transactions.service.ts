import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { DatabaseExecutor } from "@prudent/db";
import {
  breakEvenPriceKoboPerTonne,
  coverUnderFalls,
  dealEarnings,
  type Earnings,
  estimatedMargin,
  investorExposure,
  outstandingPrincipal,
  roomAboveBreakEvenBps,
  transactionTermsProblems,
  unsoldVolumeKg,
} from "@prudent/domain";
import type { AccessScope } from "../access/access-scope";
import { AuditService } from "../audit/audit.service";
import { DatabaseConnection } from "../database.connection";
import type { FieldProblem } from "../http/error-body";
import { InvalidFieldsException } from "../http/invalid-fields";
import { OrganisationsRepository } from "../organisations/organisations.repository";
import type { AlertView } from "../risks/risk.types";
import { refuseWhenCompleted } from "./completed";
import { RisksService } from "../risks/risks.service";
import type {
  CreateTransactionInput,
  InvestmentInput,
  InvestmentView,
  EarningsView,
  MarketFigures,
  PastDeal,
  TransactionDetail,
  TransactionSummary,
  UpdateTransactionInput,
} from "./transaction.types";
import {
  TransactionsRepository,
  type InvestmentLedger,
  type TransactionRecord,
} from "./transactions.repository";

const NOT_FOUND = "Transaction not found.";
const PAST_DEALS = 5;
const TERMS_LOCKED =
  "A report on this transaction has been published, so its terms can no longer change.";

@Injectable()
export class TransactionsService {
  constructor(
    private readonly connection: DatabaseConnection,
    private readonly transactions: TransactionsRepository,
    private readonly organisations: OrganisationsRepository,
    private readonly audit: AuditService,
    private readonly risks: RisksService,
  ) {}

  async list(scope: AccessScope): Promise<TransactionSummary[]> {
    const records = await this.transactions.list(scope);
    const ledger = await this.transactions.ledger(
      this.connection.db,
      scope,
      records.map((record) => record.id),
    );
    const outstanding = outstandingByTransaction(ledger);
    return records.map((record) =>
      summary(record, outstanding.get(record.id) ?? 0),
    );
  }

  async pastDeals(investeeId: string): Promise<PastDeal[]> {
    const deals = await this.transactions.pastDeals(investeeId, PAST_DEALS);
    return deals.map((deal) => ({
      id: deal.id,
      reference: deal.reference,
      title: deal.title,
      commodity: deal.commodity,
      startsOn: deal.startsOn,
      status: deal.status,
      investors: deal.investors,
      copy: {
        commodityId: deal.commodity.id,
        investorIds: deal.investors.map((investor) => investor.id),
        location: deal.location,
        activity: deal.activity,
        shortfallThresholdBps: deal.shortfallThresholdBps,
        milestoneTitles: deal.milestoneTitles,
      },
    }));
  }

  read(scope: AccessScope, id: string): Promise<TransactionDetail> {
    return this.detail(this.connection.db, scope, id);
  }

  async alerts(scope: AccessScope, id: string): Promise<AlertView[]> {
    const { db } = this.connection;
    if (!(await this.transactions.find(db, scope, id))) {
      throw new NotFoundException(NOT_FOUND);
    }
    return this.risks.alerts(db, scope, id);
  }

  async create(
    scope: AccessScope,
    input: CreateTransactionInput,
  ): Promise<TransactionDetail> {
    const { investments, milestones, ...terms } = input;
    throwIfProblems(transactionTermsProblems(input));
    // Everything or nothing: the transaction, its investments, its milestones
    // and the audit event commit together.
    const id = await this.connection.db.transaction(async (tx) => {
      await this.checkParties(tx, input);
      const created = await this.transactions.create(tx, terms);
      await this.transactions.addInvestments(tx, created.id, investments);
      await this.transactions.addMilestones(
        tx,
        created.id,
        milestones.map((milestone, index) => ({
          ...milestone,
          position: index + 1,
        })),
      );
      await this.audit.record(tx, {
        actorId: scope.userId,
        action: "transaction.created",
        entityType: "transaction",
        entityId: created.id,
        transactionId: created.id,
        details: { reference: created.reference, after: input },
      });
      return created.id;
    });
    return this.read(scope, id);
  }

  async update(
    scope: AccessScope,
    id: string,
    changes: UpdateTransactionInput,
  ): Promise<TransactionDetail> {
    await this.connection.db.transaction(async (tx) => {
      if (!(await this.transactions.lockForChange(tx, id))) {
        throw new NotFoundException(NOT_FOUND);
      }
      await refuseWhenCompleted(tx, this.transactions, id);
      if (await this.transactions.hasPublishedReport(tx, id)) {
        throw new ConflictException(TERMS_LOCKED);
      }
      const before = await this.detail(tx, scope, id);
      const { investments, milestones, ...terms } = changes;
      const nextInvestments = investments ?? before.investments.map(asInput);
      throwIfProblems(
        transactionTermsProblems({
          startsOn: terms.startsOn ?? before.startsOn,
          endsOn: terms.endsOn ?? before.endsOn,
          investments: nextInvestments,
          milestones: milestones ?? before.milestones,
        }),
      );
      await this.checkParties(tx, {
        commodityId: terms.commodityId,
        investments,
      });

      await this.transactions.updateTerms(tx, id, terms);
      if (investments) await this.replaceInvestments(tx, before, investments);
      if (milestones) {
        const known = new Set(
          before.milestones.map((milestone) => milestone.id),
        );
        const problems: FieldProblem[] = [];
        milestones.forEach((milestone, index) => {
          if (milestone.id !== undefined && !known.has(milestone.id)) {
            problems.push({
              path: `milestones.${index}.id`,
              message: "This milestone belongs to another transaction.",
            });
          }
        });
        throwIfFields(problems);
        const keptIds = new Set(milestones.map((milestone) => milestone.id));
        const mentioned = await this.transactions.milestonesInReports(
          tx,
          before.milestones
            .filter((milestone) => !keptIds.has(milestone.id))
            .map((milestone) => milestone.id),
        );
        if (mentioned.length > 0) {
          throw new ConflictException(
            `A draft report marks ${mentioned.map((title) => `"${title}"`).join(", ")} complete, so it cannot be removed. Take it out of that report first.`,
          );
        }
        const placed = milestones.map((milestone, index) => ({
          ...milestone,
          position: index + 1,
        }));
        await this.transactions.replaceMilestones(
          tx,
          id,
          placed.flatMap((milestone) =>
            milestone.id === undefined
              ? []
              : [{ ...milestone, id: milestone.id }],
          ),
        );
        await this.transactions.addMilestones(
          tx,
          id,
          placed.filter((milestone) => milestone.id === undefined),
        );
      }

      // New due dates can make a milestone overdue, or no longer overdue.
      await this.risks.evaluate(tx, id);
      const after = await this.detail(tx, scope, id);
      await this.audit.record(tx, {
        actorId: scope.userId,
        action: "transaction.updated",
        entityType: "transaction",
        entityId: id,
        transactionId: id,
        details: { before: termsOf(before), after: termsOf(after) },
      });
    });
    return this.read(scope, id);
  }

  private async detail(
    executor: DatabaseExecutor,
    scope: AccessScope,
    id: string,
  ): Promise<TransactionDetail> {
    const record = await this.transactions.find(executor, scope, id);
    // The same answer whether the transaction does not exist or belongs to
    // someone else, so a caller cannot learn which.
    if (!record) throw new NotFoundException(NOT_FOUND);
    // One after another: inside a database transaction every query shares
    // one connection, which runs a single query at a time.
    const ledger = await this.transactions.ledger(executor, scope, [id]);
    const assessment = await this.risks.assess(executor, id);
    const termsLocked = await this.transactions.hasPublishedReport(
      executor,
      id,
    );
    const investments = investmentViews(ledger);
    const outstanding = investorExposure(
      investments.map((investment) => investment.outstandingPrincipalKobo),
    );
    const figures = assessment.picture.figures;
    return {
      ...summary(record, outstanding),
      activity: record.activity,
      location: record.location,
      startsOn: record.startsOn,
      endsOn: record.endsOn,
      plannedVolumeKg: record.plannedVolumeKg,
      procurementPriceKoboPerTonne: record.procurementPriceKoboPerTonne,
      projectedSalePriceKoboPerTonne: record.projectedSalePriceKoboPerTonne,
      shortfallThresholdBps: record.shortfallThresholdBps,
      investments,
      milestones: assessment.picture.milestones,
      monitoring: figures,
      market: marketFigures({
        priceKoboPerTonne: figures.price?.koboPerTonne ?? null,
        procurementKoboPerTonne: record.procurementPriceKoboPerTonne,
        projectedSaleKoboPerTonne: record.projectedSalePriceKoboPerTonne,
        plannedVolumeKg: record.plannedVolumeKg,
        procuredVolumeKg: figures.procuredVolumeKg,
        hasPublishedReport: figures.currentReport !== null,
        // Risk is judged on the whole deal: cover compares stock with
        // everything owed, the same figure the cover on the page uses.
        dealOutstandingKobo: assessment.outstandingKobo,
        unsoldVolumeKg:
          figures.procuredVolumeKg !== null && figures.soldVolumeKg !== null
            ? unsoldVolumeKg(figures.procuredVolumeKg, figures.soldVolumeKg)
            : null,
        // Prudent and the investee see the total owed; an investor only its own.
        totalOutstandingKobo: scope.party === "investor" ? null : outstanding,
      }),
      visits: assessment.visits,
      termsLocked,
    };
  }

  /** The database would refuse these too, but without saying which field. */
  private async checkParties(
    executor: DatabaseExecutor,
    parties: {
      investeeId?: string;
      commodityId?: string;
      investments?: readonly InvestmentInput[];
    },
  ): Promise<void> {
    const ids = [
      ...(parties.investeeId ? [parties.investeeId] : []),
      ...(parties.investments ?? []).map((investment) => investment.investorId),
    ];
    const kinds = await this.organisations.kinds(executor, ids);
    const problems: FieldProblem[] = [];
    if (parties.investeeId && kinds.get(parties.investeeId) !== "investee") {
      problems.push({ path: "investeeId", message: "Choose an investee." });
    }
    (parties.investments ?? []).forEach((investment, index) => {
      if (kinds.get(investment.investorId) !== "investor") {
        problems.push({
          path: `investments.${index}.investorId`,
          message: "Choose an investor organisation.",
        });
      }
    });
    if (
      parties.commodityId &&
      !(await this.transactions.commodityExists(executor, parties.commodityId))
    ) {
      problems.push({ path: "commodityId", message: "Choose a commodity." });
    }
    throwIfFields(problems);
  }

  /**
   * Investors are matched by organisation. Money already repaid against an
   * investment fixes it: changing or removing it would rewrite the ledger.
   */
  private async replaceInvestments(
    executor: DatabaseExecutor,
    before: TransactionDetail,
    next: readonly InvestmentInput[],
  ): Promise<void> {
    const current = new Map(
      before.investments.map((investment) => [
        investment.investor.id,
        investment,
      ]),
    );
    const nextByInvestor = new Map(
      next.map((investment) => [investment.investorId, investment]),
    );
    const touched = before.investments.filter((investment) => {
      const replacement = nextByInvestor.get(investment.investor.id);
      return !replacement || !sameInvestment(asInput(investment), replacement);
    });
    const repaid = await this.transactions.investmentsWithRepayments(
      executor,
      touched.map((investment) => investment.id),
    );
    if (repaid.size > 0) {
      const names = touched
        .filter((investment) => repaid.has(investment.id))
        .map((investment) => investment.investor.name)
        .join(", ");
      throw new ConflictException(
        `Repayments are recorded against ${names}, so that investment cannot change.`,
      );
    }
    await this.transactions.removeInvestments(
      executor,
      touched
        .filter((investment) => !nextByInvestor.has(investment.investor.id))
        .map((investment) => investment.id),
    );
    for (const investment of touched) {
      const replacement = nextByInvestor.get(investment.investor.id);
      if (replacement) {
        await this.transactions.updateInvestment(
          executor,
          investment.id,
          replacement,
        );
      }
    }
    await this.transactions.addInvestments(
      executor,
      before.id,
      next.filter((investment) => !current.has(investment.investorId)),
    );
  }
}

function summary(
  record: TransactionRecord,
  outstandingPrincipalKobo: number,
): TransactionSummary {
  return {
    id: record.id,
    reference: record.reference,
    title: record.title,
    investee: record.investee,
    commodity: record.commodity,
    status: record.status,
    completedAt: record.completedAt?.toISOString() ?? null,
    outstandingPrincipalKobo,
  };
}

// Figures are worked out from the ledger on every read, never stored, so a new
// repayment shows everywhere at once.
function investmentViews(ledger: InvestmentLedger): InvestmentView[] {
  return ledger.investments.map((investment) => {
    const outstanding = outstandingPrincipal(
      investment.principalKobo,
      ledger.repayments.filter(
        (repayment) => repayment.investmentId === investment.id,
      ),
    );
    return {
      id: investment.id,
      investor: investment.investor,
      principalKobo: investment.principalKobo,
      repaidKobo: investment.principalKobo - outstanding,
      outstandingPrincipalKobo: outstanding,
      principalDueOn: investment.principalDueOn,
      contractStartsOn: investment.contractStartsOn,
      contractEndsOn: investment.contractEndsOn,
      closed: investment.closedAt !== null,
      repayments: ledger.repayments
        .filter((repayment) => repayment.investmentId === investment.id)
        .map((repayment) => ({
          id: repayment.id,
          amountKobo: repayment.amountKobo,
          receivedOn: repayment.receivedOn,
          reference: repayment.reference,
          recordedAt: repayment.recordedAt.toISOString(),
          reverses:
            repayment.reversesId === null
              ? null
              : { id: repayment.reversesId, reason: repayment.reason ?? "" },
          reversedBy:
            ledger.repayments.find((other) => other.reversesId === repayment.id)
              ?.id ?? null,
        })),
    };
  });
}

function outstandingByTransaction(
  ledger: InvestmentLedger,
): Map<string, number> {
  const views = investmentViews(ledger);
  const perTransaction = new Map<string, number[]>();
  ledger.investments.forEach((investment, index) => {
    const amounts = perTransaction.get(investment.transactionId) ?? [];
    amounts.push(views[index]?.outstandingPrincipalKobo ?? 0);
    perTransaction.set(investment.transactionId, amounts);
  });
  return new Map(
    [...perTransaction].map(([id, amounts]) => [id, investorExposure(amounts)]),
  );
}

function asInput(investment: InvestmentView): InvestmentInput {
  return {
    investorId: investment.investor.id,
    principalKobo: investment.principalKobo,
    principalDueOn: investment.principalDueOn,
    contractStartsOn: investment.contractStartsOn,
    contractEndsOn: investment.contractEndsOn,
  };
}

function sameInvestment(a: InvestmentInput, b: InvestmentInput): boolean {
  return (
    a.principalKobo === b.principalKobo &&
    a.principalDueOn === b.principalDueOn &&
    a.contractStartsOn === b.contractStartsOn &&
    a.contractEndsOn === b.contractEndsOn
  );
}

/** What the audit trail keeps of the terms: no figures worked out on read. */
function termsOf(detail: TransactionDetail) {
  return {
    commodityId: detail.commodity.id,
    title: detail.title,
    activity: detail.activity,
    location: detail.location,
    plannedVolumeKg: detail.plannedVolumeKg,
    procurementPriceKoboPerTonne: detail.procurementPriceKoboPerTonne,
    projectedSalePriceKoboPerTonne: detail.projectedSalePriceKoboPerTonne,
    shortfallThresholdBps: detail.shortfallThresholdBps,
    startsOn: detail.startsOn,
    endsOn: detail.endsOn,
    investments: detail.investments.map(asInput),
    milestones: detail.milestones.map(({ id, title, dueOn, position }) => ({
      id,
      title,
      dueOn,
      position,
    })),
  };
}

function throwIfProblems(
  problems: readonly { path: string; problem: string }[],
): void {
  throwIfFields(
    problems.map((problem) => ({
      path: problem.path,
      message: problem.problem,
    })),
  );
}

function throwIfFields(fields: FieldProblem[]): void {
  if (fields.length > 0) throw new InvalidFieldsException(fields);
}

function marketFigures(input: {
  priceKoboPerTonne: number | null;
  procurementKoboPerTonne: number | null;
  projectedSaleKoboPerTonne: number | null;
  plannedVolumeKg: number;
  procuredVolumeKg: number | null;
  hasPublishedReport: boolean;
  unsoldVolumeKg: number | null;
  dealOutstandingKobo: number;
  totalOutstandingKobo: number | null;
}): MarketFigures {
  const price = input.priceKoboPerTonne;
  const breakEven =
    input.unsoldVolumeKg !== null &&
    input.totalOutstandingKobo !== null &&
    input.totalOutstandingKobo > 0
      ? breakEvenPriceKoboPerTonne(
          input.totalOutstandingKobo,
          input.unsoldVolumeKg,
        )
      : null;
  const earnings = dealEarnings({
    plannedVolumeKg: input.plannedVolumeKg,
    procuredVolumeKg: input.procuredVolumeKg,
    procurementKoboPerTonne: input.procurementKoboPerTonne,
    projectedSaleKoboPerTonne: input.projectedSaleKoboPerTonne,
    marketKoboPerTonne: price,
  });
  return {
    estimatedMargin:
      price !== null && input.procurementKoboPerTonne !== null
        ? estimatedMargin(price, input.procurementKoboPerTonne)
        : null,
    breakEven:
      breakEven === null
        ? null
        : {
            koboPerTonne: breakEven,
            roomBps:
              price === null ? null : roomAboveBreakEvenBps(price, breakEven),
          },
    earnings: {
      plan: earningsView(earnings.plan),
      today: earningsView(earnings.today),
    },
    coverUnderFalls: coverUnderFalls({
      hasPublishedReport: input.hasPublishedReport,
      unsoldVolumeKg: input.unsoldVolumeKg ?? 0,
      priceKoboPerTonne: price,
      outstandingPrincipalKobo: input.dealOutstandingKobo,
    }),
  };
}

function earningsView(earnings: Earnings): EarningsView {
  return earnings.known
    ? {
        known: true,
        volumeKg: earnings.volumeKg,
        sellKoboPerTonne: earnings.sellKoboPerTonne,
        profitKobo: earnings.profit.kobo,
        profitBps: earnings.profit.bps,
      }
    : earnings;
}
