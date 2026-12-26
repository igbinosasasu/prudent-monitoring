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
  AlertView,
  CloseRiskInput,
  OpenAlertCount,
  RaiseRiskInput,
  RecommendationInput,
} from "./risk.types";
import { RisksService } from "./risks.service";

@Controller()
export class RisksController {
  constructor(private readonly risks: RisksService) {}

  /**
   * Lists every alert the caller may see, open first, with recommendations, for anyone signed in.
   *
   * @tag Risks
   * @security cookie
   */
  @Roles(...ALL_ROLES)
  @TypedRoute.Get("alerts")
  alerts(@Scope() scope: AccessScope): Promise<AlertView[]> {
    return this.risks.visibleAlerts(scope);
  }

  /**
   * Counts the open alerts the caller may see, for anyone signed in.
   *
   * The number beside Alerts in the menu, for every portal.
   *
   * @tag Risks
   * @security cookie
   */
  @Roles(...ALL_ROLES)
  @TypedRoute.Get("alerts/open-count")
  async openCount(@Scope() scope: AccessScope): Promise<OpenAlertCount> {
    return { open: await this.risks.openCount(scope) };
  }

  /**
   * Raises a risk on a transaction from a published report, for verifiers.
   *
   * A verifier raises what the rules cannot see, from a published report, so
   * the person who checks reports is the one who puts a risk before investors.
   *
   * @tag Risks
   * @security cookie
   */
  @Roles("prudent_verifier")
  @TypedRoute.Post("transactions/:id/risks")
  raise(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
    @TypedBody() input: RaiseRiskInput,
  ): Promise<AlertView> {
    return this.risks.raise(scope, id, input);
  }

  /**
   * Closes a risk raised by hand, with a note, for verifiers.
   *
   * @tag Risks
   * @security cookie
   */
  @Roles("prudent_verifier")
  @TypedRoute.Post("alerts/:id/close")
  close(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
    @TypedBody() input: CloseRiskInput,
  ): Promise<AlertView> {
    return this.risks.close(scope, id, input);
  }

  /**
   * Adds a recommendation to an alert, for Prudent analysts and verifiers.
   *
   * @tag Risks
   * @security cookie
   */
  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("alerts/:id/recommendations")
  addRecommendation(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
    @TypedBody() input: RecommendationInput,
  ): Promise<AlertView> {
    return this.risks.addRecommendation(scope, id, input);
  }

  /**
   * Marks a recommendation complete, for Prudent analysts and verifiers.
   *
   * @tag Risks
   * @security cookie
   */
  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("recommendations/:id/complete")
  completeRecommendation(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
  ): Promise<AlertView> {
    return this.risks.completeRecommendation(scope, id);
  }
}
