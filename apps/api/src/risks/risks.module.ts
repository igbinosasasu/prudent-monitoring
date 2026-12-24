import { Module } from "@nestjs/common";
import { PriceReaderModule } from "../market/price-reader.module";
import { RiskSchedule } from "./risk-schedule";
import { RisksController } from "./risks.controller";
import { RisksRepository } from "./risks.repository";
import { RisksService } from "./risks.service";

@Module({
  imports: [PriceReaderModule],
  controllers: [RisksController],
  providers: [RisksRepository, RisksService, RiskSchedule],
  exports: [RisksService],
})
export class RisksModule {}
