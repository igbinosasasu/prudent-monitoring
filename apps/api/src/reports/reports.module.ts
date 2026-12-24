import { Module } from "@nestjs/common";
import { RisksModule } from "../risks/risks.module";
import { TransactionsModule } from "../transactions/transactions.module";
import { EvidenceService } from "./evidence.service";
import { ReportsController } from "./reports.controller";
import { ReportsRepository } from "./reports.repository";
import { ReportsService } from "./reports.service";

@Module({
  imports: [TransactionsModule, RisksModule],
  controllers: [ReportsController],
  providers: [ReportsRepository, ReportsService, EvidenceService],
})
export class ReportsModule {}
