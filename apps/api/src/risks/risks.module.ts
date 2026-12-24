import { Module } from "@nestjs/common";
import { RisksRepository } from "./risks.repository";
import { RisksService } from "./risks.service";

@Module({
  providers: [RisksRepository, RisksService],
  exports: [RisksService],
})
export class RisksModule {}
