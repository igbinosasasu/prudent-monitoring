import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { DatabaseExecutor } from "@prudent/db";
import {
  lagosToday,
  outstandingPrincipal,
  repaymentProblems,
} from "@prudent/domain";
import type { PrudentScope } from "../access/access.decorators";
import { AuditService } from "../audit/audit.service";
import { DatabaseConnection } from "../database.connection";
import { InvalidFieldsException } from "../http/invalid-fields";
import { RisksService } from "../risks/risks.service";
import type { TransactionDetail } from "../transactions/transaction.types";
import { TransactionsRepository } from "../transactions/transactions.repository";
import { TransactionsService } from "../transactions/transactions.service";
import { refuseWhenCompleted } from "../transactions/completed";
import type { RepaymentInput, ReversalInput } from "./repayment.types";
import { RepaymentsRepository } from "./repayments.repository";

const INVESTMENT_NOT_FOUND = "Investment not found.";
const REPAYMENT_NOT_FOUND = "Repayment not found.";

@Injectable()
export class RepaymentsService {
  constructor(
    private readonly connection: DatabaseConnection,
    private readonly repayments: RepaymentsRepository,
    private readonly transactions: TransactionsRepository,
    private readonly transactionDetail: TransactionsService,
    private readonly risks: RisksService,
    private readonly audit: AuditService,
  ) {}

  /**
   * One database transaction: lock the transaction row, read what is
   * outstanding under the lock, save, re-check risks, audit. Two repayments
   * recorded at once queue on the lock, so the second sees the first.
   */
  async record(
    scope: PrudentScope,
    investmentId: string,
    input: RepaymentInput,
  ): Promise<TransactionDetail> {
    const transactionId = await this.connection.db.transaction(async (tx) => {
      const investment = await this.lockedInvestment(tx, investmentId);
      await refuseWhenCompleted(
        tx,
        this.transactions,
        investment.transactionId,
      );
      if (investment.closedAt) {
        throw new ConflictException("This investment is closed.");
      }
      const outstanding = await this.outstanding(
        tx,
        investment.id,
        investment.principalKobo,
      );
      const problems = repaymentProblems(
        input,
        outstanding,
        lagosToday(new Date()),
      );
      if (problems.length > 0) {
        throw new InvalidFieldsException(
          problems.map(({ path, problem }) => ({ path, message: problem })),
        );
      }
      const id = await this.repayments.record(tx, {
        investmentId,
        amountKobo: input.amountKobo,
        receivedOn: input.receivedOn,
        reference: input.reference,
        recordedBy: scope.userId,
      });
      await this.risks.evaluate(tx, investment.transactionId);
      await this.audit.record(tx, {
        actorId: scope.userId,
        action: "repayment.recorded",
        entityType: "repayment",
        entityId: id,
        transactionId: investment.transactionId,
        details: { investmentId, ...input, outstandingBefore: outstanding },
      });
      return investment.transactionId;
    });
    return this.transactionDetail.read(scope, transactionId);
  }

  /** A mistake is undone by a new row for the same amount, never by an edit. */
  async reverse(
    scope: PrudentScope,
    repaymentId: string,
    input: ReversalInput,
  ): Promise<TransactionDetail> {
    const transactionId = await this.connection.db.transaction(async (tx) => {
      const original = await this.repayments.repayment(tx, repaymentId);
      if (!original) throw new NotFoundException(REPAYMENT_NOT_FOUND);
      const investment = await this.lockedInvestment(tx, original.investmentId);
      await refuseWhenCompleted(
        tx,
        this.transactions,
        investment.transactionId,
      );
      if (original.reversesId !== null) {
        throw new ConflictException("A reversal cannot itself be reversed.");
      }
      const ledger = await this.repayments.ledgerOf(tx, original.investmentId);
      if (ledger.some((row) => row.reversesId === original.id)) {
        throw new ConflictException(
          "This repayment has already been reversed.",
        );
      }
      if (investment.closedAt) {
        throw new ConflictException("This investment is closed.");
      }
      const id = await this.repayments.record(tx, {
        investmentId: original.investmentId,
        amountKobo: original.amountKobo,
        receivedOn: lagosToday(new Date()),
        reference: `Reversal of ${original.reference}`,
        recordedBy: scope.userId,
        reversesId: original.id,
        reason: input.reason,
      });
      await this.risks.evaluate(tx, investment.transactionId);
      await this.audit.record(tx, {
        actorId: scope.userId,
        action: "repayment.reversed",
        entityType: "repayment",
        entityId: id,
        transactionId: investment.transactionId,
        details: {
          reverses: original.id,
          amountKobo: original.amountKobo,
          reason: input.reason,
        },
      });
      return investment.transactionId;
    });
    return this.transactionDetail.read(scope, transactionId);
  }

  async close(
    scope: PrudentScope,
    investmentId: string,
  ): Promise<TransactionDetail> {
    const transactionId = await this.connection.db.transaction(async (tx) => {
      const investment = await this.lockedInvestment(tx, investmentId);
      if (investment.closedAt) {
        throw new ConflictException("This investment is already closed.");
      }
      const outstanding = await this.outstanding(
        tx,
        investment.id,
        investment.principalKobo,
      );
      if (outstanding > 0) {
        throw new ConflictException(
          "Principal is still outstanding, so this investment cannot be closed.",
        );
      }
      const transactionId = investment.transactionId;
      const last =
        (await this.transactions.openInvestmentCount(tx, transactionId)) === 1;
      if (last) {
        // A report still in the workflow could be published after completion
        // and open alerts on a finished deal.
        const unfinished = await this.transactions.unfinishedReportTitles(
          tx,
          transactionId,
        );
        if (unfinished.length > 0) {
          throw new ConflictException(
            `This is the last open investment, and closing it completes the transaction. Publish ${unfinished.map((title) => `"${title}"`).join(", ")} first.`,
          );
        }
      }
      await this.repayments.close(tx, investmentId);
      await this.audit.record(tx, {
        actorId: scope.userId,
        action: "investment.closed",
        entityType: "investment",
        entityId: investmentId,
        transactionId,
        details: {},
      });
      if (last) {
        await this.transactions.complete(tx, transactionId);
        await this.risks.resolveAll(tx, transactionId);
        await this.audit.record(tx, {
          actorId: scope.userId,
          action: "transaction.completed",
          entityType: "transaction",
          entityId: transactionId,
          transactionId,
          details: { lastInvestmentId: investmentId },
        });
      }
      return transactionId;
    });
    return this.transactionDetail.read(scope, transactionId);
  }

  private async lockedInvestment(
    executor: DatabaseExecutor,
    investmentId: string,
  ) {
    const found = await this.repayments.investment(executor, investmentId);
    if (!found) throw new NotFoundException(INVESTMENT_NOT_FOUND);
    await this.transactions.lockForChange(executor, found.transactionId);
    // Read again under the lock, in case it was closed while waiting.
    const locked = await this.repayments.investment(executor, investmentId);
    if (!locked) throw new NotFoundException(INVESTMENT_NOT_FOUND);
    return locked;
  }

  private async outstanding(
    executor: DatabaseExecutor,
    investmentId: string,
    principalKobo: number,
  ): Promise<number> {
    return outstandingPrincipal(
      principalKobo,
      await this.repayments.ledgerOf(executor, investmentId),
    );
  }
}
