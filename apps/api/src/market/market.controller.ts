import { TypedBody, TypedParam, TypedRoute } from "@nestia/core";
import { Controller, UseGuards } from "@nestjs/common";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import {
  ALL_ROLES,
  PRUDENT_ROLES,
  type AccessScope,
} from "../access/access-scope";
import {
  PrudentOnly,
  Roles,
  Scope,
  type PrudentScope,
} from "../access/access.decorators";
import { ONE_MINUTE_MS } from "../access/per-person-limit";
import type { Uuid } from "../reports/report.types";
import type {
  CommodityPrices,
  RecordPriceInput,
  RefreshResult,
} from "./market.types";
import { MarketService } from "./market.service";

@Controller()
export class MarketController {
  constructor(private readonly market: MarketService) {}

  /**
   * Lists prices for every commodity the caller may see, for anyone signed in.
   *
   * Never calls an outside source.
   *
   * @tag Market
   * @security cookie
   */
  @Roles(...ALL_ROLES)
  @TypedRoute.Get("prices")
  list(@Scope() scope: AccessScope): Promise<CommodityPrices[]> {
    return this.market.list(scope);
  }

  /**
   * Fetches every outside price and rate now and says how each went, for Prudent analysts and verifiers.
   *
   * Limited to 5 a minute per person.
   *
   * @tag Market
   * @security cookie
   */
  @Roles(...PRUDENT_ROLES)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: ONE_MINUTE_MS } })
  @TypedRoute.Post("prices/refresh")
  refresh(): Promise<RefreshResult> {
    return this.market.refreshNow();
  }

  /**
   * Records a price by hand for a commodity with no outside source, for Prudent analysts and verifiers.
   *
   * @tag Market
   * @security cookie
   */
  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("commodities/:id/prices")
  record(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
    @TypedBody() input: RecordPriceInput,
  ): Promise<CommodityPrices> {
    return this.market.record(scope, id, input);
  }
}
