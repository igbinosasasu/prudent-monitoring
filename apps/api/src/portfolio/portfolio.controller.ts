import { TypedQuery, TypedRoute } from "@nestia/core";
import { Controller, ForbiddenException } from "@nestjs/common";
import {
  ALL_ROLES,
  PRUDENT_ROLES,
  type AccessScope,
} from "../access/access-scope";
import { Roles, Scope } from "../access/access.decorators";
import type {
  AccessEntry,
  ActivityEntry,
  ActivityQuery,
  Portfolio,
} from "./portfolio.types";
import { PortfolioService } from "./portfolio.service";

@Controller()
export class PortfolioController {
  constructor(private readonly portfolio: PortfolioService) {}

  @Roles(...ALL_ROLES)
  @TypedRoute.Get("portfolio")
  read(@Scope() scope: AccessScope): Promise<Portfolio> {
    return this.portfolio.read(scope);
  }

  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Get("activity")
  activity(@TypedQuery() query: ActivityQuery): Promise<ActivityEntry[]> {
    return this.portfolio.activity(query);
  }

  /** For an investee: who can see its records, and why. */
  @Roles("investee")
  @TypedRoute.Get("access")
  access(@Scope() scope: AccessScope): Promise<AccessEntry[]> {
    // @Roles("investee") lets only investees in; this narrows the type.
    if (scope.party !== "investee") {
      throw new ForbiddenException("Only an investee has an access page.");
    }
    return this.portfolio.access(scope.organisationId);
  }
}
