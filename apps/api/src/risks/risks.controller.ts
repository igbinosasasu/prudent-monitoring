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
import type { AlertView, RecommendationInput } from "./risk.types";
import { RisksService } from "./risks.service";

@Controller()
export class RisksController {
  constructor(private readonly risks: RisksService) {}

  /** Every alert the person may see, open first, with recommendations. */
  @Roles(...ALL_ROLES)
  @TypedRoute.Get("alerts")
  alerts(@Scope() scope: AccessScope): Promise<AlertView[]> {
    return this.risks.visibleAlerts(scope);
  }

  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("alerts/:id/recommendations")
  addRecommendation(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
    @TypedBody() input: RecommendationInput,
  ): Promise<AlertView> {
    return this.risks.addRecommendation(scope, id, input);
  }

  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("recommendations/:id/complete")
  completeRecommendation(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
  ): Promise<AlertView> {
    return this.risks.completeRecommendation(scope, id);
  }
}
