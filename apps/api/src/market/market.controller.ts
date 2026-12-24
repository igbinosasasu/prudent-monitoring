import { TypedBody, TypedParam, TypedRoute } from "@nestia/core";
import { Controller } from "@nestjs/common";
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

  /** Prices for every commodity the person may see. Never calls an outside source. */
  @Roles(...ALL_ROLES)
  @TypedRoute.Get("prices")
  list(@Scope() scope: AccessScope): Promise<CommodityPrices[]> {
    return this.market.list(scope);
  }

  /** Fetches every outside price and rate now, and says how each went. */
  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("prices/refresh")
  refresh(): Promise<RefreshResult> {
    return this.market.refreshNow();
  }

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
