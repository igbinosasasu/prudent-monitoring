import { Module } from "@nestjs/common";
import { MarketRepository } from "./market.repository";
import { PriceReader } from "./price-reader";

// Apart from MarketModule because risks read prices and the market refresh
// re-checks risks: each module imports this one instead of the other.
@Module({
  providers: [MarketRepository, PriceReader],
  exports: [MarketRepository, PriceReader],
})
export class PriceReaderModule {}
