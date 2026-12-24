import { Module } from "@nestjs/common";
import { RisksModule } from "../risks/risks.module";
import { TransactionsModule } from "../transactions/transactions.module";
import { RepaymentsController } from "./repayments.controller";
import { RepaymentsRepository } from "./repayments.repository";
import { RepaymentsService } from "./repayments.service";

@Module({
  imports: [TransactionsModule, RisksModule],
  controllers: [RepaymentsController],
  providers: [RepaymentsRepository, RepaymentsService],
})
export class RepaymentsModule {}
