import { Module } from "@nestjs/common";
import { RiskSchedule } from "./risk-schedule";
import { RisksController } from "./risks.controller";
import { RisksRepository } from "./risks.repository";
import { RisksService } from "./risks.service";

@Module({
  controllers: [RisksController],
  providers: [RisksRepository, RisksService, RiskSchedule],
  exports: [RisksService],
})
export class RisksModule {}
