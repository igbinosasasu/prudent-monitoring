import { Module } from "@nestjs/common";
import { RisksModule } from "../risks/risks.module";
import { MarketController } from "./market.controller";
import { MarketRefresh } from "./market-refresh";
import { MarketSchedule } from "./market-schedule";
import { MarketService } from "./market.service";
import { PriceReaderModule } from "./price-reader.module";

@Module({
  imports: [PriceReaderModule, RisksModule],
  controllers: [MarketController],
  providers: [MarketService, MarketRefresh, MarketSchedule],
})
export class MarketModule {}
