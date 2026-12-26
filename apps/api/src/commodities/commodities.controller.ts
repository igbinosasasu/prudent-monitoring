import { TypedRoute } from "@nestia/core";
import { Controller } from "@nestjs/common";
import { PRUDENT_ROLES } from "../access/access-scope";
import { Roles } from "../access/access.decorators";
import { CommoditiesRepository } from "./commodities.repository";
import type { Commodity } from "./commodity.types";

// A single read with nothing to coordinate, so no service sits between.
@Controller("commodities")
export class CommoditiesController {
  constructor(private readonly commodities: CommoditiesRepository) {}

  /**
   * Lists every commodity, for Prudent analysts and verifiers.
   *
   * @tag Market
   * @security cookie
   */
  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Get()
  list(): Promise<Commodity[]> {
    return this.commodities.list();
  }
}
