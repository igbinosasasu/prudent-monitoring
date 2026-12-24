import { Injectable, NotFoundException } from "@nestjs/common";
import { investorExposure, outstandingPrincipal } from "@prudent/domain";
import type { AccessScope } from "../access/access-scope";
import type {
  TransactionDetail,
  TransactionSummary,
} from "./transaction.types";
import {
  TransactionsRepository,
  type InvestmentLedger,
  type TransactionRecord,
} from "./transactions.repository";

@Injectable()
export class TransactionsService {
  constructor(private readonly transactions: TransactionsRepository) {}

  async list(scope: AccessScope): Promise<TransactionSummary[]> {
    const records = await this.transactions.list(scope);
    const outstanding = outstandingByTransaction(
      await this.transactions.ledger(
        scope,
        records.map((record) => record.id),
      ),
    );
    return records.map((record) => summary(record, outstanding));
  }

  async read(scope: AccessScope, id: string): Promise<TransactionDetail> {
    const record = await this.transactions.find(scope, id);
    // The same answer whether the transaction does not exist or belongs to
    // someone else, so a caller cannot learn which.
    if (!record) throw new NotFoundException("Transaction not found.");
    const outstanding = outstandingByTransaction(
      await this.transactions.ledger(scope, [record.id]),
    );
    return {
      ...summary(record, outstanding),
      activity: record.activity,
      location: record.location,
      startsOn: record.startsOn,
      endsOn: record.endsOn,
    };
  }
}

function summary(
  record: TransactionRecord,
  outstanding: ReadonlyMap<string, number>,
): TransactionSummary {
  return {
    id: record.id,
    reference: record.reference,
    title: record.title,
    investee: record.investee,
    commodity: record.commodity,
    status: record.status,
    outstandingPrincipalKobo: outstanding.get(record.id) ?? 0,
  };
}

// Figures are worked out from the ledger on every read, never stored, so a new
// repayment shows everywhere at once.
function outstandingByTransaction(
  ledger: InvestmentLedger,
): Map<string, number> {
  const perInvestment = new Map<string, number>();
  for (const investment of ledger.investments) {
    perInvestment.set(
      investment.id,
      outstandingPrincipal(
        investment.principalKobo,
        ledger.repayments.filter(
          (repayment) => repayment.investmentId === investment.id,
        ),
      ),
    );
  }

  const perTransaction = new Map<string, number[]>();
  for (const investment of ledger.investments) {
    const amounts = perTransaction.get(investment.transactionId) ?? [];
    amounts.push(perInvestment.get(investment.id) ?? 0);
    perTransaction.set(investment.transactionId, amounts);
  }
  return new Map(
    [...perTransaction].map(([id, amounts]) => [id, investorExposure(amounts)]),
  );
}
