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
  ActivityPage,
  ActivityQuery,
  Portfolio,
} from "./portfolio.types";
import { PortfolioService } from "./portfolio.service";

@Controller()
export class PortfolioController {
  constructor(private readonly portfolio: PortfolioService) {}

  /**
   * Returns portfolio figures for the transactions the caller may see, for anyone signed in.
   *
   * @tag Portfolio
   * @security cookie
   */
  @Roles(...ALL_ROLES)
  @TypedRoute.Get("portfolio")
  read(@Scope() scope: AccessScope): Promise<Portfolio> {
    return this.portfolio.read(scope);
  }

  /**
   * Lists recorded actions, for one transaction or all, a page at a time, for Prudent analysts and verifiers.
   *
   * @tag Portfolio
   * @security cookie
   */
  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Get("activity")
  activity(@TypedQuery() query: ActivityQuery): Promise<ActivityPage> {
    return this.portfolio.activity(query);
  }

  /**
   * Lists who can see the investee's records and why, for investees.
   *
   * @tag Portfolio
   * @security cookie
   */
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
