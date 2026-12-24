import { Injectable } from "@nestjs/common";
import { investments, repayments, type DatabaseExecutor } from "@prudent/db";
import { eq } from "drizzle-orm";

@Injectable()
export class RepaymentsRepository {
  async investment(executor: DatabaseExecutor, id: string) {
    const [row] = await executor
      .select({
        id: investments.id,
        transactionId: investments.transactionId,
        principalKobo: investments.principalKobo,
        closedAt: investments.closedAt,
      })
      .from(investments)
      .where(eq(investments.id, id));
    return row ?? null;
  }

  ledgerOf(executor: DatabaseExecutor, investmentId: string) {
    return executor
      .select({
        id: repayments.id,
        amountKobo: repayments.amountKobo,
        reversesId: repayments.reversesId,
      })
      .from(repayments)
      .where(eq(repayments.investmentId, investmentId));
  }

  async repayment(executor: DatabaseExecutor, id: string) {
    const [row] = await executor
      .select({
        id: repayments.id,
        investmentId: repayments.investmentId,
        amountKobo: repayments.amountKobo,
        receivedOn: repayments.receivedOn,
        reference: repayments.reference,
        reversesId: repayments.reversesId,
      })
      .from(repayments)
      .where(eq(repayments.id, id));
    return row ?? null;
  }

  async record(
    executor: DatabaseExecutor,
    row: {
      investmentId: string;
      amountKobo: number;
      receivedOn: string;
      reference: string;
      recordedBy: string;
      reversesId?: string;
      reason?: string;
    },
  ): Promise<string> {
    const [created] = await executor
      .insert(repayments)
      .values(row)
      .returning({ id: repayments.id });
    if (!created) throw new Error("Recording a repayment returned no row");
    return created.id;
  }

  // Only the investment changes: the transaction row keeps its updatedAt,
  // which publishing compares with the time a report was verified.
  async close(executor: DatabaseExecutor, investmentId: string): Promise<void> {
    await executor
      .update(investments)
      .set({ closedAt: new Date() })
      .where(eq(investments.id, investmentId));
  }
}
