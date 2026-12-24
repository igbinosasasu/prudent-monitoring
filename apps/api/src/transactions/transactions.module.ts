import { Module } from "@nestjs/common";
import { OrganisationsModule } from "../organisations/organisations.module";
import { RisksModule } from "../risks/risks.module";
import { TransactionsController } from "./transactions.controller";
import { TransactionsRepository } from "./transactions.repository";
import { TransactionsService } from "./transactions.service";

@Module({
  imports: [OrganisationsModule, RisksModule],
  exports: [TransactionsRepository, TransactionsService],
  controllers: [TransactionsController],
  providers: [TransactionsRepository, TransactionsService],
})
export class TransactionsModule {}
