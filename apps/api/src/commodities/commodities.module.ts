import { Module } from "@nestjs/common";
import { CommoditiesController } from "./commodities.controller";
import { CommoditiesRepository } from "./commodities.repository";

@Module({
  controllers: [CommoditiesController],
  providers: [CommoditiesRepository],
})
export class CommoditiesModule {}
