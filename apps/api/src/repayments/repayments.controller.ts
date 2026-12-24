import { TypedBody, TypedParam, TypedRoute } from "@nestia/core";
import { Controller } from "@nestjs/common";
import { PRUDENT_ROLES } from "../access/access-scope";
import {
  PrudentOnly,
  Roles,
  type PrudentScope,
} from "../access/access.decorators";
import type { Uuid } from "../reports/report.types";
import type { TransactionDetail } from "../transactions/transaction.types";
import type { RepaymentInput, ReversalInput } from "./repayment.types";
import { RepaymentsService } from "./repayments.service";

@Controller()
export class RepaymentsController {
  constructor(private readonly repayments: RepaymentsService) {}

  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("investments/:id/repayments")
  record(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
    @TypedBody() input: RepaymentInput,
  ): Promise<TransactionDetail> {
    return this.repayments.record(scope, id, input);
  }

  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("repayments/:id/reversal")
  reverse(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
    @TypedBody() input: ReversalInput,
  ): Promise<TransactionDetail> {
    return this.repayments.reverse(scope, id, input);
  }

  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("investments/:id/close")
  close(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
  ): Promise<TransactionDetail> {
    return this.repayments.close(scope, id);
  }
}
