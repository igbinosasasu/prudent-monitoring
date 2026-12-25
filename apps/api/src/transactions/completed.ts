import { ConflictException } from "@nestjs/common";
import type { DatabaseExecutor } from "@prudent/db";
import type { TransactionsRepository } from "./transactions.repository";

export const COMPLETED =
  "This transaction is completed: every investment is closed, so it takes no new reports, repayments, recommendations or changes to its terms.";

/** A completed transaction can be read, never added to. */
export async function refuseWhenCompleted(
  executor: DatabaseExecutor,
  transactions: TransactionsRepository,
  transactionId: string,
): Promise<void> {
  if (await transactions.isCompleted(executor, transactionId)) {
    throw new ConflictException(COMPLETED);
  }
}
