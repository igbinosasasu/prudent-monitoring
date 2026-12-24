import { Module } from "@nestjs/common";
import { RisksModule } from "../risks/risks.module";
import { TransactionsModule } from "../transactions/transactions.module";
import { PortfolioController } from "./portfolio.controller";
import { PortfolioRepository } from "./portfolio.repository";
import { PortfolioService } from "./portfolio.service";

@Module({
  imports: [TransactionsModule, RisksModule],
  controllers: [PortfolioController],
  providers: [PortfolioRepository, PortfolioService],
})
export class PortfolioModule {}
